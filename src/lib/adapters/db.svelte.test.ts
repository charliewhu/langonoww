import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	DICTIONARY_DATABASE_NAME,
	READING_DATABASE_NAME,
	openDictionaryStore,
	openPersistedStore,
	openReadingStore,
} from '#lib/adapters/db'
import { appDictionarySeedConfig, appReadingDefaults } from '#lib/composition/defaults'
import { createTestUow } from '#lib/test-utils/uow'
import { createTextService, createWordService } from '#lib/services'
import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'
import { createSpanishDictionarySeed, dictionaryFixtureEntries } from '#lib/test-utils/dictionary'

type RawTables = Record<string, Record<string, unknown>>

const databases = new Set<string>()

function trackDatabase(prefix: string) {
	const name = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
	databases.add(name)
	return name
}

function deleteDatabase(name: string) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(name)
		request.onsuccess = () => resolve()
		request.onerror = () => reject(request.error)
		request.onblocked = () => reject(new Error(`Blocked deleting database ${name}`))
	})
}

function seedRawTables(databaseName: string, tables: RawTables) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.open(databaseName, 3)
		request.onupgradeneeded = () => {
			for (const storeName of ['t', 'v', 'm']) {
				if (!request.result.objectStoreNames.contains(storeName)) {
					request.result.createObjectStore(storeName, { keyPath: 'k' })
				}
			}
		}
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
			const transaction = db.transaction(['t', 'v'], 'readwrite')
			const store = transaction.objectStore('t')
			for (const [tableName, rows] of Object.entries(tables)) {
				store.put({ k: tableName, v: rows })
			}
			transaction.oncomplete = () => {
				db.close()
				resolve()
			}
			transaction.onerror = () => {
				db.close()
				reject(transaction.error)
			}
		}
	})
}

function readRawTables(databaseName: string) {
	return new Promise<RawTables>((resolve, reject) => {
		const request = indexedDB.open(databaseName)
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
			const transaction = db.transaction(['t'], 'readonly')
			const getAll = transaction.objectStore('t').getAll()
			let entries: [string, Record<string, unknown>][] = []
			getAll.onsuccess = () => {
				entries = (getAll.result as Array<{ k: string; v: Record<string, unknown> }>).map(
					(row) => [row.k, row.v] as const,
				)
			}
			transaction.oncomplete = () => {
				db.close()
				resolve(Object.fromEntries(entries))
			}
			transaction.onerror = transaction.onabort = () => {
				db.close()
				reject(getAll.error ?? transaction.error)
			}
		}
	})
}

function snapshotTables(tables: unknown) {
	return JSON.parse(JSON.stringify(tables)) as unknown
}

const readingTables: RawTables = {
	users: { '1': { id: '1' } },
	languages: { es: { code: 'es', name: 'Spanish' } },
	readers: { '1:es': { id: '1:es', user: '1', language: 'es' } },
	texts: {
		'legacy-text': {
			reader: '1:es',
			title: 'legacy title',
			content: 'hola amigo',
			completionCount: 0,
		},
	},
	words: { 'legacy-hola': { reader: '1:es', name: 'hola', status: 'known', seen: 4 } },
	text_words: {
		'legacy-tw': { text: 'legacy-text', word: 'legacy-hola', name: 'hola', order: 0 },
	},
}

const readingTableNames = ['languages', 'readers', 'text_words', 'texts', 'users', 'words']

function persistedStoreOptions({
	readingDatabaseName,
	dictionaryDatabaseName,
	seedVersion,
	loadSeed,
}: {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	seedVersion?: number
	loadSeed?: () => Promise<SpanishDictionarySeed>
} = {}) {
	return {
		readingDatabaseName,
		dictionaryDatabaseName,
		readingDefaults: appReadingDefaults(),
		dictionaryLanguage: appDictionarySeedConfig.language,
		dictionarySeedVersion: seedVersion ?? appDictionarySeedConfig.seedVersion,
		loadDictionarySeed: loadSeed ?? appDictionarySeedConfig.loadSeed,
	}
}

function readingStoreOptions(databaseName: string) {
	return { databaseName, defaults: appReadingDefaults() }
}

function dictionaryStoreOptions({
	databaseName,
	seedVersion,
	loadSeed,
	language = appDictionarySeedConfig.language,
}: {
	databaseName: string
	seedVersion: number
	loadSeed: () => Promise<SpanishDictionarySeed>
	language?: string
}) {
	return { databaseName, language, seedVersion, loadSeed }
}

afterEach(async () => {
	vi.restoreAllMocks()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('persisted reading and Dictionary stores', () => {
	it('uses separate IndexedDB databases and cleans stale dictionary rows without losing reading data', async () => {
		expect(READING_DATABASE_NAME).toEqual('langonoww')
		expect(DICTIONARY_DATABASE_NAME).toEqual('langonoww-dictionary')

		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		await seedRawTables(readingDb, {
			...readingTables,
			dictionaries: { es: { language: 'es', version: 1 } },
			dictionary_entries: {
				'es:hola:interj': {
					dictionary: 'es',
					headword: 'hola',
					partOfSpeech: 'interj',
					frequency: 1,
					translations: JSON.stringify(['hello']),
					forms: JSON.stringify(['hola']),
				},
			},
		})
		const seed = createSpanishDictionarySeed()

		const { store, dictionaryStore } = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seedVersion: seed.version,
				loadSeed: async () => seed,
			}),
		)

		expect(store.getTable('users')).toEqual(readingTables.users)
		expect(store.getTable('languages')).toEqual(readingTables.languages)
		expect(store.getTable('readers')).toEqual(readingTables.readers)
		expect(store.getTable('texts')).toEqual(readingTables.texts)
		expect(store.getTable('words')).toEqual(readingTables.words)
		expect(store.getTable('text_words')).toEqual(readingTables.text_words)
		expect(Object.keys(store.getTables()).sort()).toEqual(readingTableNames)
		expect(Object.keys(await readRawTables(readingDb)).sort()).toEqual(readingTableNames)

		expect(dictionaryStore.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 1 })
		expect(dictionaryStore.getRowCount('dictionary_entries')).toEqual(4)
		expect(Object.keys(await readRawTables(dictionaryDb)).sort()).toEqual([
			'dictionaries',
			'dictionary_entries',
		])
	})

	it('does not rewrite the reading database on boot when no cleanup or migration is needed', async () => {
		const readingDb = trackDatabase('reading')
		await seedRawTables(readingDb, readingTables)
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')

		const { store } = await openReadingStore(readingStoreOptions(readingDb))

		expect(store.getTable('users')).toEqual(readingTables.users)
		expect(store.getTable('languages')).toEqual(readingTables.languages)
		expect(store.getTable('readers')).toEqual(readingTables.readers)
		expect(store.getTable('texts')).toEqual(readingTables.texts)
		expect(store.getTable('words')).toEqual(readingTables.words)
		expect(store.getTable('text_words')).toEqual(readingTables.text_words)
		expect(put).not.toHaveBeenCalled()
	})

	it('persists migrated legacy reading data on boot when migration changes data', async () => {
		const readingDb = trackDatabase('reading')
		await seedRawTables(readingDb, {
			users: readingTables.users,
			languages: readingTables.languages,
			readers: { '0': { id: '1' } },
			texts: {
				'legacy-text': {
					reader: '1',
					title: 'legacy title',
					content: 'hola amigo',
					completionCount: 0,
				},
			},
			words: {
				'legacy-hola': { reader: '1', name: 'hola', status: 'known', seen: 4 },
			},
			text_words: {
				'legacy-tw': { text: 'legacy-text', word: 'legacy-hola', name: 'hola', order: 0 },
			},
		})

		const { store } = await openReadingStore(readingStoreOptions(readingDb))

		expect(store.getTable('readers')).toEqual(readingTables.readers)
		expect(store.getRow('texts', 'legacy-text')?.reader).toEqual('1:es')
		expect(store.getRow('words', 'legacy-hola')?.reader).toEqual('1:es')
		const persisted = await readRawTables(readingDb)
		expect(persisted.readers).toEqual(readingTables.readers)
		expect((persisted.texts?.['legacy-text'] as { reader?: string }).reader).toEqual('1:es')
		expect((persisted.words?.['legacy-hola'] as { reader?: string }).reader).toEqual('1:es')
	})

	it('loads and saves a fresh Dictionary store once and does not seed or save an up-to-date store on boot', async () => {
		const dictionaryDb = trackDatabase('dictionary')
		const seed = createSpanishDictionarySeed()
		const freshLoadSeed = vi.fn(async () => seed)

		const fresh = await openDictionaryStore(
			dictionaryStoreOptions({
				databaseName: dictionaryDb,
				seedVersion: seed.version,
				loadSeed: freshLoadSeed,
			}),
		)

		expect(freshLoadSeed).toHaveBeenCalledTimes(1)
		expect(fresh.store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 1 })
		expect(fresh.store.getRowCount('dictionary_entries')).toEqual(4)
		expect(Object.keys(await readRawTables(dictionaryDb)).sort()).toEqual([
			'dictionaries',
			'dictionary_entries',
		])

		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const upToDateLoadSeed = vi.fn(async () => seed)
		const reopened = await openDictionaryStore(
			dictionaryStoreOptions({
				databaseName: dictionaryDb,
				seedVersion: seed.version,
				loadSeed: upToDateLoadSeed,
			}),
		)

		expect(upToDateLoadSeed).not.toHaveBeenCalled()
		expect(put).not.toHaveBeenCalled()
		expect(reopened.store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 1 })
		expect(reopened.store.getRow('dictionary_entries', 'es:amigo:n')).toEqual({
			dictionary: 'es',
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 500,
			translations: JSON.stringify(['friend']),
			forms: JSON.stringify(['amigo', 'amigos']),
		})
	})

	it('loads the seed once and refreshes only the Dictionary store when the seed version changes', async () => {
		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		await seedRawTables(readingDb, readingTables)
		const firstSeed = createSpanishDictionarySeed({
			version: 1,
			entries: [dictionaryFixtureEntries.hola],
		})
		const secondSeed = createSpanishDictionarySeed({
			version: 2,
			entries: [{ ...dictionaryFixtureEntries.amigo, translations: ['pal'] }],
		})

		const first = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seedVersion: firstSeed.version,
				loadSeed: async () => firstSeed,
			}),
		)
		const readingBefore = snapshotTables(first.store.getTables())
		expect(first.dictionaryStore.getRowCount('dictionary_entries')).toEqual(1)
		expect(first.dictionaryStore.getRow('dictionary_entries', 'es:hola:interj')).toBeDefined()

		const upgradeLoadSeed = vi.fn(async () => secondSeed)
		const second = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seedVersion: secondSeed.version,
				loadSeed: upgradeLoadSeed,
			}),
		)

		expect(upgradeLoadSeed).toHaveBeenCalledTimes(1)
		expect(second.dictionaryStore.getRow('dictionaries', 'es')).toEqual({
			language: 'es',
			version: 2,
		})
		expect(second.dictionaryStore.hasRow('dictionary_entries', 'es:hola:interj')).toBe(false)
		expect(
			second.dictionaryStore.getCell('dictionary_entries', 'es:amigo:n', 'translations'),
		).toEqual(JSON.stringify(['pal']))
		expect(snapshotTables(second.store.getTables())).toEqual(readingBefore)
		expect(Object.keys(await readRawTables(readingDb)).sort()).toEqual(readingTableNames)
	})

	it('persists Reader commits only to the reading database, never the Dictionary database', async () => {
		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		const seed = createSpanishDictionarySeed()
		const { store, dictionaryStore, persist } = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seedVersion: seed.version,
				loadSeed: async () => seed,
			}),
		)
		const dictionaryBefore = snapshotTables(dictionaryStore.getTables())
		const { uow } = createTestUow(store, dictionaryStore, persist)
		const writtenDatabases: string[] = []
		const originalPut = IDBObjectStore.prototype.put
		const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
			this: IDBObjectStore,
			...args: [unknown, unknown?]
		) {
			writtenDatabases.push(this.transaction.db.name)
			return originalPut.apply(this, args as never)
		})

		const text = await createTextService(uow).createText('1:es', {
			title: 'Hola',
			content: 'hola amigo',
		})
		await createWordService(uow).markWordKnown('1:es', text.words[0].word!.id)

		expect(put).toHaveBeenCalled()
		expect(new Set(writtenDatabases)).toEqual(new Set([readingDb]))
		expect(dictionaryStore.getTables()).toEqual(dictionaryBefore)
		expect(snapshotTables(dictionaryStore.getTables())).toEqual(dictionaryBefore)
		const rawReading = await readRawTables(readingDb)
		expect(Object.keys(rawReading).sort()).toEqual(readingTableNames)
		expect(
			(rawReading.words?.[text.words[0].word!.id] as { status?: string } | undefined)?.status,
		).toEqual('known')
	})
})
