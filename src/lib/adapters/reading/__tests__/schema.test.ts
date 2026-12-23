import { describe, it, expect } from 'vitest'
import {
	createReadingStoreWithSchema,
	seedDefaults,
	type ReadingStore,
} from '#lib/adapters/reading/schema'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import { Language, User } from '#lib/domain'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { testReadingDefaults } from '#lib/test-utils/uow'

const title = 'title'
const content = 'This: example'
const defaults = testReadingDefaults

describe('reading store schema', () => {
	it('excludes dictionary tables from the reading store', () => {
		const store = createReadingStoreWithSchema()

		const tableNames = Object.keys(JSON.parse(store.getTablesSchemaJson())).sort()

		expect(tableNames).toEqual(['languages', 'readers', 'text_words', 'texts', 'users', 'words'])
	})
})

describe('seedDefaults', () => {
	it('seeds the single User, supported Languages, and a Reader for each Language', () => {
		const store = createReadingStoreWithSchema()

		seedDefaults(store, defaults)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
			it: { code: 'it', name: 'Italian' },
		})
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
			'1:it': { id: '1:it', user: '1', language: 'it' },
		})
	})

	it('is idempotent and does not overwrite existing data', () => {
		const store = createReadingStoreWithSchema()
		seedDefaults(store, defaults)
		store.setRow('texts', 'existing', {
			reader: '1:es',
			title,
			content,
			completionCount: 0,
		})

		seedDefaults(store, defaults)

		expect(store.getRow('texts', 'existing')).toEqual({
			reader: '1:es',
			title,
			content,
			completionCount: 0,
			lastNewlyKnownWordIds: '[]',
		})
		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
			it: { code: 'it', name: 'Italian' },
		})
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
			'1:it': { id: '1:it', user: '1', language: 'it' },
		})
	})

	it('adds a missing Language and Reader idempotently without touching existing reading data', () => {
		const store = createReadingStoreWithSchema()
		const spanishOnlyDefaults = { ...defaults, languages: [defaults.languages[0]] }
		seedDefaults(store, spanishOnlyDefaults)
		store.setRow('texts', 'existing', {
			reader: '1:es',
			title,
			content,
			completionCount: 0,
		})
		store.setRow('text_words', 'tw-existing', {
			text: 'existing',
			name: 'hola',
			order: 0,
		})
		store.setRow('words', 'word-existing', {
			reader: '1:es',
			name: 'hola',
			status: 'known',
			seen: 2,
		})

		seedDefaults(store, defaults)
		seedDefaults(store, defaults)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
			it: { code: 'it', name: 'Italian' },
		})
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
			'1:it': { id: '1:it', user: '1', language: 'it' },
		})
		expect(store.getRow('texts', 'existing')).toEqual({
			reader: '1:es',
			title,
			content,
			completionCount: 0,
			lastNewlyKnownWordIds: '[]',
		})
		expect(store.getRow('text_words', 'tw-existing')).toEqual({
			text: 'existing',
			name: 'hola',
			order: 0,
		})
		expect(store.getRow('words', 'word-existing')).toEqual({
			reader: '1:es',
			name: 'hola',
			status: 'known',
			seen: 2,
		})
	})

	it('seeds only the defaults supplied by composition', () => {
		const store = createReadingStoreWithSchema()
		const french = new Language({ code: 'fr', name: 'French' })
		const user = User.reconstitute({ id: '9' })

		seedDefaults(store, {
			user,
			languages: [french],
		})

		expect(store.getTable('users')).toEqual({ '9': { id: '9' } })
		expect(store.getTable('languages')).toEqual({ fr: { code: 'fr', name: 'French' } })
		expect(store.getTable('readers')).toEqual({
			'9:fr': { id: '9:fr', user: '9', language: 'fr' },
		})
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
		seedDefaults(readingStore, defaults)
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
