import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import { createStore } from 'tinybase/with-schemas'
import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'
import seedJson from '../dictionary/spanish-en.seed.json'

const spanishDictionarySeed = seedJson as SpanishDictionarySeed

export const tablesSchema = {
	readers: {
		id: { type: 'string' },
	},
	texts: {
		reader: { type: 'string' },
		title: { type: 'string' },
		content: { type: 'string' },
		firstCompletedAt: { type: 'number' },
		lastCompletedAt: { type: 'number' },
		completionCount: { type: 'number', default: 0 },
		lastNewlyKnownWordIds: { type: 'string' },
	},
	text_words: {
		text: { type: 'string' },
		word: { type: 'string' },
		name: { type: 'string' },
		order: { type: 'number' },
	},
	words: {
		reader: { type: 'string' },
		name: { type: 'string' },
		status: { type: 'string', default: 'unknown' },
		seen: { type: 'number', default: 0 },
	},
	dictionaries: {
		language: { type: 'string' },
		version: { type: 'number' },
	},
	dictionary_entries: {
		dictionary: { type: 'string' },
		headword: { type: 'string' },
		partOfSpeech: { type: 'string' },
		frequency: { type: 'number' },
		translations: { type: 'string' },
		forms: { type: 'string' },
	},
} as const

export function createStoreWithSchema() {
	return createStore().setTablesSchema(tablesSchema)
}

export type TinybaseStore = ReturnType<typeof createStoreWithSchema>

export function seedDefaultReader(store: TinybaseStore) {
	// TODO: remove hack, only 1 user with 1 language for now
	store.setRow('readers', '1', { id: '1' })
}

export function seedDictionary(
	store: TinybaseStore,
	seed: SpanishDictionarySeed = spanishDictionarySeed,
) {
	const existing = store.getRow('dictionaries', seed.language)
	if (existing.version === seed.version) return false

	store.startTransaction()
	try {
		for (const [id, row] of Object.entries(store.getTable('dictionary_entries'))) {
			if (row.dictionary === seed.language) store.delRow('dictionary_entries', id)
		}

		for (const entry of seed.entries) {
			store.setRow(
				'dictionary_entries',
				`${seed.language}:${entry.headword}:${entry.partOfSpeech}`,
				{
					dictionary: seed.language,
					headword: entry.headword,
					partOfSpeech: entry.partOfSpeech,
					frequency: entry.frequency,
					translations: JSON.stringify(entry.translations),
					forms: JSON.stringify(entry.forms),
				},
			)
		}

		store.setRow('dictionaries', seed.language, {
			language: seed.language,
			version: seed.version,
		})
		store.finishTransaction()
	} catch (error) {
		store.finishTransaction(() => true)
		throw error
	}

	return true
}

export async function openPersistedStore() {
	const store = createStoreWithSchema()
	const persister = createIndexedDbPersister(store, 'langonoww')

	try {
		await persister.startAutoPersisting()
	} catch (error) {
		console.error('Failed to initialize database:', error)
		throw error
	}

	seedDefaultReader(store)
	seedDictionary(store)
	await persister.save()

	return store
}
