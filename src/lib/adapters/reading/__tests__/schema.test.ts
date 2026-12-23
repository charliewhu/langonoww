import { describe, it, expect } from 'vitest'
import { createReadingStoreWithSchema, type ReadingStore } from '#lib/adapters/reading/schema'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

describe('reading store schema', () => {
	it('creates a mergeable store so local reading data keeps merge metadata', () => {
		const store = createReadingStoreWithSchema()

		expect(store.isMergeable()).toEqual(true)
	})

	it('excludes dictionary tables from the reading store', () => {
		const store = createReadingStoreWithSchema()

		const tableNames = Object.keys(JSON.parse(store.getTablesSchemaJson())).sort()

		expect(tableNames).toEqual(['languages', 'readers', 'text_words', 'texts', 'users', 'words'])
	})

	it('starts without Users, Languages or Readers until a Reader is ensured or saved', () => {
		const store = createReadingStoreWithSchema()

		expect(store.getTable('users')).toEqual({})
		expect(store.getTable('languages')).toEqual({})
		expect(store.getTable('readers')).toEqual({})
	})
})

function snapshotReaderData(store: ReadingStore) {
	return {
		users: store.getTable('users'),
		languages: store.getTable('languages'),
		readers: store.getTable('readers'),
		texts: store.getTable('texts'),
		text_words: store.getTable('text_words'),
		words: store.getTable('words'),
	}
}

describe('seedDictionary', () => {
	it('seeds dictionary entries and seed version into a Dictionary store', () => {
		const store = createDictionaryStoreWithSchema()

		expect(seedDictionary(store, createSpanishDictionarySeed())).toBe(true)

		expect(store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 1 })
		expect(store.getRowCount('dictionary_entries')).toEqual(4)
		expect(store.getRow('dictionary_entries', 'es:amigo:n')).toEqual({
			dictionary: 'es',
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 500,
			translations: JSON.stringify(['friend']),
			forms: JSON.stringify(['amigo', 'amigos']),
		})
	})

	it('leaves User, Reader, Language, Text and Word data untouched', () => {
		const readingStore = createReadingStoreWithSchema()
		readingStore.setRow('users', '1', { id: '1' })
		readingStore.setRow('languages', 'es', { code: 'es', name: 'Spanish' })
		readingStore.setRow('readers', '1:es', { id: '1:es', user: '1', language: 'es' })
		readingStore.setRow('texts', 'text-1', {
			reader: '1:es',
			title: 'Hola',
			content: 'hola amigo',
			completionCount: 0,
		})
		readingStore.setRow('words', 'word-1', {
			reader: '1:es',
			name: 'hola',
			status: 'known',
			seen: 3,
		})
		readingStore.setRow('text_words', 'tw-1', {
			text: 'text-1',
			word: 'word-1',
			name: 'hola',
			order: 0,
		})
		const before = snapshotReaderData(readingStore)
		const dictionaryStore = createDictionaryStoreWithSchema()

		seedDictionary(dictionaryStore, createSpanishDictionarySeed())
		seedDictionary(dictionaryStore, createSpanishDictionarySeed())

		expect(snapshotReaderData(readingStore)).toEqual(before)
	})

	it('does nothing when the seed version already matches', () => {
		const store = createDictionaryStoreWithSchema()
		seedDictionary(store, createSpanishDictionarySeed())
		store.setCell('dictionary_entries', 'es:amigo:n', 'translations', JSON.stringify(['custom']))

		expect(seedDictionary(store, createSpanishDictionarySeed())).toBe(false)

		expect(store.getCell('dictionary_entries', 'es:amigo:n', 'translations')).toEqual(
			JSON.stringify(['custom']),
		)
	})

	it('replaces seed-owned rows on version change without touching other dictionaries', () => {
		const store = createDictionaryStoreWithSchema()
		seedDictionary(store, createSpanishDictionarySeed({ version: 1 }))
		store.setRow('dictionaries', 'fr', { language: 'fr', version: 9 })
		store.setRow('dictionary_entries', 'fr:bonjour:interj', {
			dictionary: 'fr',
			headword: 'bonjour',
			partOfSpeech: 'interj',
			frequency: 10,
			translations: JSON.stringify(['hello']),
			forms: JSON.stringify(['bonjour']),
		})

		expect(
			seedDictionary(
				store,
				createSpanishDictionarySeed({
					version: 2,
					entries: [
						{
							headword: 'amigo',
							partOfSpeech: 'n',
							frequency: 500,
							translations: ['friend', 'partner'],
							forms: ['amigo', 'amigos'],
						},
					],
				}),
			),
		).toBe(true)

		expect(store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 2 })
		expect(store.getRowIds('dictionary_entries').filter((id) => id.startsWith('es:'))).toEqual([
			'es:amigo:n',
		])
		expect(store.getCell('dictionary_entries', 'es:amigo:n', 'translations')).toEqual(
			JSON.stringify(['friend', 'partner']),
		)
		expect(store.getRow('dictionaries', 'fr')).toEqual({ language: 'fr', version: 9 })
		expect(store.getRow('dictionary_entries', 'fr:bonjour:interj')).toBeDefined()
	})
})
