import { describe, it, expect } from 'vitest'
import {
	createDictionaryStoreWithSchema,
	createStoreWithSchema,
	seedDefaults,
	seedDictionary,
	type TinybaseStore,
} from '#lib/adapters/db'
import { Language, User } from '#lib/domain'
import { appReadingDefaults } from '#lib/composition/defaults'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const title = 'title'
const content = 'This: example'
const defaults = appReadingDefaults()

describe('database', () => {
	it('can add texts', async () => {
		const store = createStoreWithSchema()
		expect(store.getRowCount('texts')).toEqual(0)
		store.addRow('texts', { title, content })

		expect(store.getRowCount('texts')).toEqual(1)
	})

	it('can add words', async () => {
		const store = createStoreWithSchema()
		expect(store.getRowCount('words')).toEqual(0)

		store.addRow('words', { name: 'word' })
		expect(store.getRowCount('words')).toEqual(1)
	})
})

describe('seedDefaults', () => {
	it('seeds the single User, Spanish Language, and default Spanish Reader', () => {
		const store = createStoreWithSchema()

		seedDefaults(store, defaults)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({ es: { code: 'es', name: 'Spanish' } })
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})

	it('is idempotent and does not overwrite existing data', () => {
		const store = createStoreWithSchema()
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
		})
		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})

	it('seeds only the defaults supplied by composition', () => {
		const store = createStoreWithSchema()
		const french = new Language({ code: 'fr', name: 'French' })
		const user = User.reconstitute({ id: '9' })

		seedDefaults(store, {
			user,
			defaultLanguage: french,
			languages: [french],
			defaultReaderId: '9:fr',
		})

		expect(store.getTable('users')).toEqual({ '9': { id: '9' } })
		expect(store.getTable('languages')).toEqual({ fr: { code: 'fr', name: 'French' } })
		expect(store.getTable('readers')).toEqual({
			'9:fr': { id: '9:fr', user: '9', language: 'fr' },
		})
	})
})

function snapshotReaderData(store: TinybaseStore) {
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
		const readingStore = createStoreWithSchema()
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
