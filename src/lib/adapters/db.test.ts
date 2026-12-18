import { describe, it, expect } from 'vitest'
import {
	createStoreWithSchema,
	seedDefaultReader,
	seedDictionary,
	type TinybaseStore,
} from '#lib/adapters/db'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const title = 'title'
const content = 'This: example'

function snapshotReaderData(store: TinybaseStore) {
	return {
		readers: store.getTable('readers'),
		texts: store.getTable('texts'),
		text_words: store.getTable('text_words'),
		words: store.getTable('words'),
	}
}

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

describe('seedDictionary', () => {
	it('seeds dictionary entries and seed version into TinyBase', () => {
		const store = createStoreWithSchema()

		seedDictionary(store, createSpanishDictionarySeed())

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

	it('does nothing when the seed version already matches', () => {
		const store = createStoreWithSchema()
		seedDictionary(store, createSpanishDictionarySeed())
		store.setCell('dictionary_entries', 'es:amigo:n', 'translations', JSON.stringify(['custom']))

		seedDictionary(store, createSpanishDictionarySeed())

		expect(store.getCell('dictionary_entries', 'es:amigo:n', 'translations')).toEqual(
			JSON.stringify(['custom']),
		)
	})

	it('replaces seed-owned rows on version change without touching reader data or other dictionaries', () => {
		const store = createStoreWithSchema()
		seedDefaultReader(store)
		store.setRow('texts', 'text-1', {
			reader: '1',
			title: 'Hola',
			content: 'hola amigo',
			completionCount: 0,
		})
		const before = snapshotReaderData(store)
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
		)

		expect(store.getRow('dictionaries', 'es')).toEqual({ language: 'es', version: 2 })
		expect(store.getRowIds('dictionary_entries').filter((id) => id.startsWith('es:'))).toEqual([
			'es:amigo:n',
		])
		expect(store.getRow('dictionaries', 'fr')).toEqual({ language: 'fr', version: 9 })
		expect(snapshotReaderData(store)).toEqual(before)
	})
})
