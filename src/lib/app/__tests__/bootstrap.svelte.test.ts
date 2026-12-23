import { afterEach, describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import type * as syncController from '#lib/adapters/sync/controller'
import { bootstrap } from '#lib/app/bootstrap'
import type { SyncStatus } from '#lib/services/ports'
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
} from '#lib/test-utils/dictionary'
import { deleteDatabase, readRawTables } from '#lib/test-utils/indexedDb'

const databases = new Set<string>()

const routeConfig = {
	user: domain.User.reconstitute({ id: '1' }),
}

function createFakeSyncController(initialStatus: SyncStatus, onStart: () => unknown = () => {}) {
	let status = initialStatus
	let startImpl = onStart
	const listeners = new Set<() => void>()
	const start = vi.fn(() => startImpl())
	const destroy = vi.fn(async () => {})
	return {
		controller: {
			getStatus: () => status,
			subscribe(listener: () => void) {
				listeners.add(listener)
				return () => {
					listeners.delete(listener)
				}
			},
			start,
			stop: vi.fn(async () => {}),
			destroy,
		} satisfies syncController.SyncController,
		start,
		destroy,
		setStart(nextStart: () => unknown) {
			startImpl = nextStart
		},
		setStatus(nextStatus: SyncStatus) {
			status = nextStatus
			for (const listener of [...listeners]) listener()
		},
	}
}

function trackDatabase(prefix: string) {
	const name = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
	databases.add(name)
	return name
}

afterEach(async () => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('composition bootstrap', () => {
	it('opens the reading store without seeding defaults or opening Dictionary stores, then loads only the requested Language', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDbs = {
			es: trackDatabase('bootstrap-dictionary-es'),
			it: trackDatabase('bootstrap-dictionary-it'),
		}
		const spanishSeed = createSpanishDictionarySeed({ version: 3 })
		const italianSeed = createItalianDictionarySeed({ version: 1 })
		const loadSpanishSeed = vi.fn(async () => spanishSeed)
		const loadItalianSeed = vi.fn(async () => italianSeed)

		const result = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: (languageCode) =>
				dictionaryDbs[languageCode as keyof typeof dictionaryDbs],
			dictionarySeeds: [
				{ language: 'es', version: 3, loadSeed: loadSpanishSeed },
				{ language: 'it', version: 1, loadSeed: loadItalianSeed },
			],
			sync: false,
		})
		expect(Object.keys(result)).toEqual(['services'])
		const { services } = result

		const reading = await readRawTables(readingDb)
		expect(reading.users ?? {}).toEqual({})
		expect(reading.languages ?? {}).toEqual({})
		expect(reading.readers ?? {}).toEqual({})

		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		const italian = new domain.Language({ code: 'it', name: 'Italian' })
		expect(services.dictionary.getStatus(spanish)).toEqual('idle')
		expect(services.dictionary.getStatus(italian)).toEqual('idle')
		expect(loadSpanishSeed).not.toHaveBeenCalled()
		expect(loadItalianSeed).not.toHaveBeenCalled()
		expect(services.dictionary.lookupTranslations(spanish, 'hola')).toEqual([])
		expect(loadSpanishSeed).not.toHaveBeenCalled()

		await services.dictionary.ensureLoaded(spanish)

		expect(loadSpanishSeed).toHaveBeenCalledTimes(1)
		expect(loadItalianSeed).not.toHaveBeenCalled()
		expect(services.dictionary.getStatus(spanish)).toEqual('ready')
		expect(services.dictionary.getStatus(italian)).toEqual('idle')
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		const spanishRows = await readRawTables(dictionaryDbs.es)
		expect(spanishRows.dictionaries).toEqual({ es: { language: 'es', version: 3 } })
		expect(Object.keys(spanishRows.dictionary_entries ?? {})).toEqual(
			expect.arrayContaining(['es:hola:interj']),
		)
		expect(services.dictionary.lookupTranslations(italian, 'uomini')).toEqual([])

		await services.dictionary.ensureLoaded(italian)

		expect(loadItalianSeed).toHaveBeenCalledTimes(1)
		expect(services.dictionary.getStatus(italian)).toEqual('ready')
		expect(
			services.dictionary
				.lookupTranslations(italian, 'uomini')
				.map((translation) => translation.format()),
		).toEqual(['man (n)'])
		const italianRows = await readRawTables(dictionaryDbs.it)
		expect(italianRows.dictionaries).toEqual({ it: { language: 'it', version: 1 } })
		expect(Object.keys(italianRows.dictionary_entries ?? {})).toEqual(
			expect.arrayContaining(['it:uomo:n']),
		)

		expect(await services.word.getWords(spanish)).toEqual([])
		expect(await services.word.getWords(italian)).toEqual([])

		await services.reader.ensureReader(spanish)
		const reopened = await readingSchema.openReadingStoreAtDatabase(readingDb)
		expect(reopened.store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(reopened.store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
		})
		expect(reopened.store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})

	it('records a Dictionary load failure on the Language status without failing boot', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		const failure = new Error('seed fetch failed')
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [
				{
					language: 'es',
					version: 3,
					loadSeed: async () => {
						throw failure
					},
				},
			],
			sync: false,
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

		await expect(services.dictionary.ensureLoaded(spanish)).rejects.toThrow('seed fetch failed')
		expect(services.dictionary.getStatus(spanish)).toEqual('error')
		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()
		const reading = await readRawTables(readingDb)
		expect(reading.readers ?? {}).toEqual({})
	})
	it('rejects a fetched seed whose version does not match the manifest version', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [
				{
					language: 'es',
					version: 3,
					loadSeed: async () => createSpanishDictionarySeed({ version: 2 }),
				},
			],
			sync: false,
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

		await expect(services.dictionary.ensureLoaded(spanish)).rejects.toThrow(
			/Dictionary seed version mismatch for es/,
		)
		expect(services.dictionary.getStatus(spanish)).toEqual('error')
		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()
	})

	it('retries a failed Dictionary load on a later ensureLoaded and notifies recovery', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		const spanishSeed = createSpanishDictionarySeed({ version: 3 })
		const loadSpanishSeed = vi
			.fn()
			.mockRejectedValueOnce(new Error('Failed to fetch'))
			.mockResolvedValueOnce(spanishSeed)
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [{ language: 'es', version: 3, loadSeed: loadSpanishSeed }],
			sync: false,
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		const statuses: string[] = []
		services.dictionary.subscribe(() => statuses.push(services.dictionary.getStatus(spanish)))

		await expect(services.dictionary.ensureLoaded(spanish)).rejects.toThrow('Failed to fetch')
		expect(services.dictionary.getStatus(spanish)).toEqual('error')
		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()

		await services.dictionary.ensureLoaded(spanish)
		expect(loadSpanishSeed).toHaveBeenCalledTimes(2)
		expect(services.dictionary.getStatus(spanish)).toEqual('ready')
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		expect(statuses).toEqual(['loading', 'error', 'loading', 'ready'])
	})

	it('keeps a previously seeded Dictionary usable offline when its refresh fails and retries later', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		await dictionarySchema.openDictionaryStore({
			databaseName: dictionaryDb,
			seed: {
				language: 'es',
				version: 1,
				loadSeed: async () => createSpanishDictionarySeed({ version: 1 }),
			},
		})
		const refreshedSeed = createSpanishDictionarySeed({
			version: 2,
			entries: [
				{
					headword: 'hola',
					partOfSpeech: 'interj',
					frequency: 600,
					translations: ['greetings'],
					forms: ['hola'],
				},
			],
		})
		const loadSpanishSeed = vi
			.fn()
			.mockRejectedValueOnce(new Error('Failed to fetch'))
			.mockResolvedValueOnce(refreshedSeed)
		const consoleError = vi.spyOn(console, 'error')
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [{ language: 'es', version: 2, loadSeed: loadSpanishSeed }],
			sync: false,
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

		await services.dictionary.ensureLoaded(spanish)
		expect(loadSpanishSeed).toHaveBeenCalledTimes(1)
		expect(services.dictionary.getStatus(spanish)).toEqual('ready')
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		expect(consoleError).not.toHaveBeenCalled()

		await services.dictionary.ensureLoaded(spanish)
		expect(loadSpanishSeed).toHaveBeenCalledTimes(2)
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['greetings (interj)'])
	})

	it('keeps sync disabled with an offline status and no sockets when sync is false', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const fakeWebSocket = vi.fn()
		vi.stubGlobal('WebSocket', fakeWebSocket)

		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			sync: false,
		})

		expect(services.sync.getStatus()).toEqual('offline')
		expect(fakeWebSocket).not.toHaveBeenCalled()

		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		await services.reader.ensureReader(spanish)
		await services.text.createText(spanish, { title: 'local', content: 'hola' })
		const reopened = await readingSchema.openReadingStoreAtDatabase(readingDb)
		expect(Object.values(reopened.store.getTable('texts')).map((text) => text.title)).toEqual([
			'local',
		])
	})

	it('starts injected sync after the local reading store opens and exposes status reactively', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const existing = await readingSchema.openReadingStoreAtDatabase(readingDb)
		existing.store.setRow('users', '1', { id: '1' })
		existing.store.setRow('languages', 'es', { code: 'es', name: 'Spanish' })
		existing.store.setRow('readers', '1:es', { id: '1:es', user: '1', language: 'es' })
		await existing.save()

		const fake = createFakeSyncController('syncing')
		let observedStoreDuringCreation: syncController.SyncControllerOptions['store'] | undefined
		const createController = vi.fn((options: syncController.SyncControllerOptions) => {
			observedStoreDuringCreation = options.store
			return fake.controller
		})

		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			sync: {
				url: 'ws://example.test/sync/user/1',
				retry: { initialDelayMs: 25 },
				createController,
			},
		})

		expect(createController).toHaveBeenCalledTimes(1)
		expect(createController.mock.calls[0][0]).toMatchObject({
			userId: '1',
			url: 'ws://example.test/sync/user/1',
			retry: { initialDelayMs: 25 },
		})
		expect(observedStoreDuringCreation?.getRow('users', '1')).toEqual({ id: '1' })
		expect(fake.start).toHaveBeenCalledTimes(1)
		expect(fake.destroy).not.toHaveBeenCalled()
		expect(services.sync.getStatus()).toEqual('syncing')

		const updates: SyncStatus[] = []
		services.sync.subscribe(() => updates.push(services.sync.getStatus()))
		fake.setStatus('synced')
		fake.setStatus('offline')

		expect(updates).toEqual(['synced', 'offline'])
	})

	it('keeps bootstrap and local reading usable when controller creation fails', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const createController = vi.fn(() => {
			throw new Error('sync unavailable')
		})

		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			sync: { createController },
		})

		expect(services.sync.getStatus()).toEqual('error')
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		await services.reader.ensureReader(spanish)
		await services.text.createText(spanish, { title: 'local', content: 'hola' })
		expect(services.reader.getReader(spanish)?.texts.map((text) => text.title)).toEqual(['local'])
		const reopened = await readingSchema.openReadingStoreAtDatabase(readingDb)
		expect(Object.values(reopened.store.getTable('texts')).map((text) => text.title)).toEqual([
			'local',
		])
	})

	it('reports error and keeps local reading usable when starting injected sync throws', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const fake = createFakeSyncController('syncing', () => {
			throw new Error('start failed')
		})

		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			sync: { createController: () => fake.controller },
		})

		expect(services.sync.getStatus()).toEqual('error')
		expect(fake.destroy).toHaveBeenCalledTimes(1)
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		await services.reader.ensureReader(spanish)
		await services.text.createText(spanish, { title: 'still works', content: 'hola' })
		expect(services.reader.getReader(spanish)?.texts.map((text) => text.title)).toEqual([
			'still works',
		])
	})

	it('reports error when starting injected sync rejects asynchronously', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const fake = createFakeSyncController('syncing')
		fake.setStart(async () => {
			throw new Error('async start failed')
		})

		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			sync: { createController: () => fake.controller },
		})

		await vi.waitFor(() => expect(services.sync.getStatus()).toEqual('error'))
		expect(fake.destroy).toHaveBeenCalledTimes(1)
	})
})
