import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	DICTIONARY_DATABASE_NAME,
	READING_DATABASE_NAME,
	openDictionaryStore,
	openPersistedStore,
	openReadingStore,
} from '#lib/adapters/db'
import type { DictionarySeed } from '#lib/dictionary/conversion'
import type { DictionarySeedConfig } from '#lib/dictionary/config'
import { appReadingDefaults } from '#lib/composition/defaults'
import { createTestUow } from '#lib/test-utils/uow'
import { createTextService, createWordService } from '#lib/services'
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
	italianDictionaryFixtureEntries,
} from '#lib/test-utils/dictionary'
import { readRawTables, type RawTables } from '#lib/test-utils/indexedDb'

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

function cloneTables(tables: unknown) {
	return JSON.parse(JSON.stringify(tables)) as unknown
}

const readingTables: RawTables = {
	users: { '1': { id: '1' } },
	languages: {
		es: { code: 'es', name: 'Spanish' },
		it: { code: 'it', name: 'Italian' },
	},
	readers: {
		'1:es': { id: '1:es', user: '1', language: 'es' },
		'1:it': { id: '1:it', user: '1', language: 'it' },
	},
	texts: {
		'text-1': {
			reader: '1:es',
			title: 'title',
			content: 'hola amigo',
			completionCount: 0,
			lastNewlyKnownWordIds: '[]',
		},
	},
	words: { 'word-hola': { reader: '1:es', name: 'hola', status: 'known', seen: 4 } },
	text_words: {
		'tw-1': { text: 'text-1', word: 'word-hola', name: 'hola', order: 0 },
	},
}

const readingTableNames = ['languages', 'readers', 'text_words', 'texts', 'users', 'words']

function persistedStoreOptions({
	readingDatabaseName,
	dictionaryDatabaseName,
	seeds,
}: {
	readingDatabaseName?: string
	dictionaryDatabaseName?: string
	seeds: readonly DictionarySeedConfig[]
}) {
	return {
		readingDatabaseName,
		dictionaryDatabaseName,
		readingDefaults: appReadingDefaults(),
		dictionarySeeds: seeds,
	}
}

function readingStoreOptions(databaseName: string) {
	return { databaseName, defaults: appReadingDefaults() }
}

function dictionaryStoreOptions({
	databaseName,
	seeds,
}: {
	databaseName: string
	seeds: readonly DictionarySeedConfig[]
}) {
	return { databaseName, seeds }
}

function seedConfig({
	language,
	version,
	seed,
}: {
	language: string
	version: number
	seed: DictionarySeed
}) {
	const loadSeed = vi.fn(async () => seed)
	return { language, version, seed, loadSeed }
}

function spanishConfig(version = 3, overrides: Partial<DictionarySeed> = {}) {
	const seed = createSpanishDictionarySeed({ version, ...overrides })
	return seedConfig({ language: 'es', version, seed })
}

function italianConfig(version = 1, overrides: Partial<DictionarySeed> = {}) {
	const seed = createItalianDictionarySeed({ version, ...overrides })
	return seedConfig({ language: 'it', version, seed })
}

afterEach(async () => {
	vi.restoreAllMocks()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('persisted reading and Dictionary stores', () => {
	it('uses separate IndexedDB databases for reading and Dictionary data', async () => {
		expect(READING_DATABASE_NAME).toEqual('langonoww')
		expect(DICTIONARY_DATABASE_NAME).toEqual('langonoww-dictionary')

		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		await seedRawTables(readingDb, readingTables)
		const spanish = spanishConfig()
		const italian = italianConfig()

		const { store, dictionaryStore } = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds: [spanish, italian],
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

		expect(dictionaryStore.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 3 })
		expect(dictionaryStore.getRow('dictionaries', 'it')).toEqual({ language: 'it', version: 1 })
		expect(dictionaryStore.getRowCount('dictionary_entries')).toEqual(8)
		expect(Object.keys(await readRawTables(dictionaryDb)).sort()).toEqual([
			'dictionaries',
			'dictionary_entries',
		])
	})

	it('does not rewrite the reading database on boot when defaults are already seeded', async () => {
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

	it('imports both Language seeds on a fresh Dictionary store and saves once', async () => {
		const dictionaryDb = trackDatabase('dictionary')
		const spanish = spanishConfig()
		const italian = italianConfig()
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')

		const fresh = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seeds: [spanish, italian] }),
		)

		expect(spanish.loadSeed).toHaveBeenCalledTimes(1)
		expect(italian.loadSeed).toHaveBeenCalledTimes(1)
		expect(fresh.store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 3 })
		expect(fresh.store.getRow('dictionaries', 'it')).toEqual({ language: 'it', version: 1 })
		expect(fresh.store.getRowCount('dictionary_entries')).toEqual(8)
		expect(put).toHaveBeenCalledTimes(2)
		const raw = await readRawTables(dictionaryDb)
		expect(Object.keys(raw).sort()).toEqual(['dictionaries', 'dictionary_entries'])
		expect(Object.keys(raw.dictionaries ?? {}).sort()).toEqual(['es', 'it'])
	})

	it('does not import seeds or save when every Language seed is up to date', async () => {
		const dictionaryDb = trackDatabase('dictionary')
		const initial = await openDictionaryStore(
			dictionaryStoreOptions({
				databaseName: dictionaryDb,
				seeds: [spanishConfig(), italianConfig()],
			}),
		)
		const before = cloneTables(initial.store.getTables())
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const spanish = spanishConfig()
		const italian = italianConfig()

		const reopened = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seeds: [spanish, italian] }),
		)

		expect(spanish.loadSeed).not.toHaveBeenCalled()
		expect(italian.loadSeed).not.toHaveBeenCalled()
		expect(put).not.toHaveBeenCalled()
		expect(cloneTables(reopened.store.getTables())).toEqual(before)
	})

	it('imports only a missing Language seed while preserving the current Language Dictionary', async () => {
		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		await seedRawTables(readingDb, readingTables)
		const first = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds: [spanishConfig()],
			}),
		)
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const spanish = spanishConfig()
		const italian = italianConfig()

		const second = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds: [spanish, italian],
			}),
		)

		expect(spanish.loadSeed).not.toHaveBeenCalled()
		expect(italian.loadSeed).toHaveBeenCalledTimes(1)
		expect(put).toHaveBeenCalledTimes(2)
		expect(second.dictionaryStore.getRow('dictionaries', 'es')).toEqual({
			language: 'es',
			version: 3,
		})
		expect(second.dictionaryStore.getRow('dictionaries', 'it')).toEqual({
			language: 'it',
			version: 1,
		})
		expect(second.dictionaryStore.getRow('dictionary_entries', 'es:hola:interj')).toEqual(
			first.dictionaryStore.getRow('dictionary_entries', 'es:hola:interj'),
		)
		expect(
			Object.entries(second.dictionaryStore.getTable('dictionary_entries'))
				.filter(([id]) => id.startsWith('es:'))
				.map(([, row]) => row),
		).toEqual(
			Object.entries(first.dictionaryStore.getTable('dictionary_entries'))
				.filter(([id]) => id.startsWith('es:'))
				.map(([, row]) => row),
		)
		expect(second.dictionaryStore.getRowCount('dictionary_entries')).toEqual(8)
		expect(cloneTables(second.store.getTables())).toEqual(readingTables)
	})

	it('refreshes only the stale Language on seed-version change and leaves other data untouched', async () => {
		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		await seedRawTables(readingDb, readingTables)
		const first = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds: [spanishConfig(), italianConfig()],
			}),
		)
		const readingBefore = cloneTables(first.store.getTables())
		const italianBefore = cloneTables([
			first.dictionaryStore.getRow('dictionaries', 'it'),
			...Object.entries(first.dictionaryStore.getTable('dictionary_entries'))
				.filter(([id]) => id.startsWith('it:'))
				.map(([, row]) => row),
		])
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const spanish = spanishConfig()
		const updatedItalian = italianConfig(2, {
			entries: [
				{
					...italianDictionaryFixtureEntries.uomo,
					translations: ['man', 'gentleman'],
				},
			],
		})

		const second = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds: [spanish, updatedItalian],
			}),
		)

		expect(spanish.loadSeed).not.toHaveBeenCalled()
		expect(updatedItalian.loadSeed).toHaveBeenCalledTimes(1)
		expect(put).toHaveBeenCalledTimes(2)
		expect(second.dictionaryStore.getRow('dictionaries', 'es')).toEqual({
			language: 'es',
			version: 3,
		})
		expect(second.dictionaryStore.getRow('dictionaries', 'it')).toEqual({
			language: 'it',
			version: 2,
		})
		expect(
			Object.keys(second.dictionaryStore.getTable('dictionary_entries')).filter((id) =>
				id.startsWith('es:'),
			),
		).toEqual(
			Object.keys(first.dictionaryStore.getTable('dictionary_entries')).filter((id) =>
				id.startsWith('es:'),
			),
		)
		expect(second.dictionaryStore.getRow('dictionary_entries', 'it:uomo:n')).toEqual({
			dictionary: 'it',
			headword: 'uomo',
			partOfSpeech: 'n',
			frequency: 0,
			translations: JSON.stringify(['man', 'gentleman']),
			forms: JSON.stringify(['uomo', 'uomini']),
		})
		expect(
			Object.keys(second.dictionaryStore.getTable('dictionary_entries')).filter((id) =>
				id.startsWith('it:'),
			),
		).toEqual(['it:uomo:n'])
		expect(cloneTables(second.store.getTables())).toEqual(readingBefore)
		expect(italianBefore).not.toEqual([
			second.dictionaryStore.getRow('dictionaries', 'it'),
			second.dictionaryStore.getRow('dictionary_entries', 'it:uomo:n'),
		])
		expect(Object.keys(await readRawTables(readingDb)).sort()).toEqual(readingTableNames)
	})

	it('persists Reader commits only to the reading database, never the Dictionary database', async () => {
		const readingDb = trackDatabase('reading')
		const dictionaryDb = trackDatabase('dictionary')
		const seeds = [spanishConfig(), italianConfig()]
		const { store, dictionaryStore, persist } = await openPersistedStore(
			persistedStoreOptions({
				readingDatabaseName: readingDb,
				dictionaryDatabaseName: dictionaryDb,
				seeds,
			}),
		)
		const dictionaryBefore = cloneTables(dictionaryStore.getTables())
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
		const rawReading = await readRawTables(readingDb)
		expect(Object.keys(rawReading).sort()).toEqual(readingTableNames)
		expect(
			(rawReading.words?.[text.words[0].word!.id] as { status?: string } | undefined)?.status,
		).toEqual('known')
	})
})
