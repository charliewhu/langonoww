import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	createDictionaryStoreWithSchema,
	dictionaryDatabaseNameFor,
	openDictionaryStore,
	type DictionarySeedSpec,
} from '#lib/adapters/dictionary/schema'
import { openReadingStore, READING_DATABASE_NAME } from '#lib/adapters/reading/schema'
import type { DictionarySeed } from '#lib/adapters/dictionary/conversion'
import { testReadingDefaults } from '#lib/test-utils/uow'
import { createTestUow } from '#lib/test-utils/uow'
import { createTextService, createWordService } from '#lib/services'
import { Language } from '#lib/domain'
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

const spanish = new Language({ code: 'es', name: 'Spanish' })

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

function dictionaryStoreOptions({
	databaseName,
	seed,
}: {
	databaseName?: string
	seed: DictionarySeedSpec
}) {
	return { databaseName, seed }
}

afterEach(async () => {
	vi.restoreAllMocks()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('persisted reading store', () => {
	it('uses a separate database from per-Language Dictionary stores', async () => {
		expect(READING_DATABASE_NAME).toEqual('langonoww')
		expect(dictionaryDatabaseNameFor('es')).toEqual('langonoww-dictionary-es')
		expect(dictionaryDatabaseNameFor('it')).toEqual('langonoww-dictionary-it')
		expect(dictionaryDatabaseNameFor('es')).not.toEqual(dictionaryDatabaseNameFor('it'))

		const readingDb = trackDatabase('reading')
		await seedRawTables(readingDb, readingTables)
		const { store } = await openReadingStore({
			databaseName: readingDb,
			defaults: testReadingDefaults,
		})

		expect(store.getTable('users')).toEqual(readingTables.users)
		expect(store.getTable('languages')).toEqual(readingTables.languages)
		expect(store.getTable('readers')).toEqual(readingTables.readers)
		expect(store.getTable('texts')).toEqual(readingTables.texts)
		expect(store.getTable('words')).toEqual(readingTables.words)
		expect(store.getTable('text_words')).toEqual(readingTables.text_words)
		expect(Object.keys(store.getTables()).sort()).toEqual(readingTableNames)
		expect(Object.keys(await readRawTables(readingDb)).sort()).toEqual(readingTableNames)
	})

	it('does not rewrite the reading database on boot when defaults are already seeded', async () => {
		const readingDb = trackDatabase('reading')
		await seedRawTables(readingDb, readingTables)
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')

		const { store } = await openReadingStore({
			databaseName: readingDb,
			defaults: testReadingDefaults,
		})

		expect(store.getTable('users')).toEqual(readingTables.users)
		expect(store.getTable('texts')).toEqual(readingTables.texts)
		expect(store.getTable('words')).toEqual(readingTables.words)
		expect(put).not.toHaveBeenCalled()
	})

	it('persists Reader commits only to the reading database, never the Dictionary store', async () => {
		const readingDb = trackDatabase('reading')
		const { store, persist } = await openReadingStore({
			databaseName: readingDb,
			defaults: testReadingDefaults,
		})
		const dictionaryStore = createDictionaryStoreWithSchema()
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

		const text = await createTextService(uow, testReadingDefaults.user).createText(spanish, {
			title: 'Hola',
			content: 'hola amigo',
		})
		await createWordService(uow, testReadingDefaults.user).markWordKnown(
			spanish,
			text.words[0].word!.id,
		)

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

describe('per-Language Dictionary stores', () => {
	it('imports a seed into a fresh Language store and saves once', async () => {
		const dictionaryDb = trackDatabase('dictionary-es')
		const spanish = spanishConfig()
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')

		const fresh = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seed: spanish }),
		)

		expect(spanish.loadSeed).toHaveBeenCalledTimes(1)
		expect(fresh.store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 3 })
		expect(fresh.store.getRowCount('dictionary_entries')).toEqual(4)
		expect(put).toHaveBeenCalledTimes(2)
		const raw = await readRawTables(dictionaryDb)
		expect(Object.keys(raw).sort()).toEqual(['dictionaries', 'dictionary_entries'])
		expect(Object.keys(raw.dictionaries ?? {})).toEqual(['es'])
	})

	it('does not import the seed or save when the Language seed is up to date', async () => {
		const dictionaryDb = trackDatabase('dictionary-es')
		const initial = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seed: spanishConfig() }),
		)
		const before = cloneTables(initial.store.getTables())
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const spanish = spanishConfig()

		const reopened = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seed: spanish }),
		)

		expect(spanish.loadSeed).not.toHaveBeenCalled()
		expect(put).not.toHaveBeenCalled()
		expect(cloneTables(reopened.store.getTables())).toEqual(before)
	})

	it('refreshes only the stale Language rows in its own store and leaves other data untouched', async () => {
		const dictionaryDb = trackDatabase('dictionary-it')
		const initial = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seed: italianConfig() }),
		)
		const before = cloneTables(initial.store.getTables())
		const put = vi.spyOn(IDBObjectStore.prototype, 'put')
		const updatedItalian = italianConfig(2, {
			entries: [
				{
					...italianDictionaryFixtureEntries.uomo,
					translations: ['man', 'gentleman'],
				},
			],
		})

		const second = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: dictionaryDb, seed: updatedItalian }),
		)

		expect(updatedItalian.loadSeed).toHaveBeenCalledTimes(1)
		expect(put).toHaveBeenCalledTimes(2)
		expect(second.store.getRow('dictionaries', 'it')).toEqual({ language: 'it', version: 2 })
		expect(second.store.getCell('dictionaries', 'es', 'version')).toBeUndefined()
		expect(second.store.getTables()).not.toEqual(before)
		expect(
			Object.keys(second.store.getTable('dictionary_entries')).filter((id) => id.startsWith('it:')),
		).toEqual(['it:uomo:n'])
		expect(second.store.getRow('dictionary_entries', 'it:uomo:n')).toEqual({
			dictionary: 'it',
			headword: 'uomo',
			partOfSpeech: 'n',
			frequency: 0,
			translations: JSON.stringify(['man', 'gentleman']),
			forms: JSON.stringify(['uomo', 'uomini']),
		})
	})

	it('keeps Spanish and Italian stores independent', async () => {
		const spanishDb = trackDatabase('dictionary-es')
		const italianDb = trackDatabase('dictionary-it')
		const spanish = spanishConfig()
		const italian = italianConfig()

		const spanishStore = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: spanishDb, seed: spanish }),
		)
		expect(spanish.loadSeed).toHaveBeenCalledTimes(1)
		expect(italian.loadSeed).not.toHaveBeenCalled()
		expect(spanishStore.store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 3 })
		expect(spanishStore.store.getCell('dictionaries', 'it', 'version')).toBeUndefined()

		const italianStore = await openDictionaryStore(
			dictionaryStoreOptions({ databaseName: italianDb, seed: italian }),
		)
		expect(italian.loadSeed).toHaveBeenCalledTimes(1)
		expect(italianStore.store.getRow('dictionaries', 'it')).toEqual({ language: 'it', version: 1 })
		expect(italianStore.store.getCell('dictionaries', 'es', 'version')).toBeUndefined()
		expect(Object.keys((await readRawTables(italianDb)).dictionaries ?? {})).toEqual(['it'])
	})
})
