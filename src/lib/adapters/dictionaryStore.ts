import { createStore } from 'tinybase/with-schemas'
import * as storeConnection from '#lib/adapters/storeConnection'
import type { DictionarySeedConfig } from '#lib/dictionary/config'

export const DICTIONARY_DATABASE_NAME = 'langonoww-dictionary'

export const dictionaryTablesSchema = {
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

export function createDictionaryStoreWithSchema() {
	return createStore().setTablesSchema(dictionaryTablesSchema)
}

export type DictionaryStore = ReturnType<typeof createDictionaryStoreWithSchema>

export interface DictionarySeedEntry {
	readonly headword: string
	readonly partOfSpeech: string
	readonly frequency: number
	readonly translations: readonly string[]
	readonly forms: readonly string[]
}

export interface DictionarySeed {
	readonly version: number
	readonly language: string
	readonly entries: readonly DictionarySeedEntry[]
}

export function seedDictionary(store: DictionaryStore, seed: DictionarySeed) {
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

export interface OpenDictionaryStoreOptions {
	databaseName?: string
	seeds: readonly DictionarySeedConfig[]
}

function hasSeedVersion(store: DictionaryStore, language: string, version: number) {
	return store.getRow('dictionaries', language)?.version === version
}

export async function openDictionaryStore({
	databaseName = DICTIONARY_DATABASE_NAME,
	seeds,
}: OpenDictionaryStoreOptions) {
	const { store } = await storeConnection.connectPersistedStore({
		createStore: createDictionaryStoreWithSchema,
		databaseName,
		errorMessage: 'Failed to initialize dictionary database:',
		initialize: async ({ store, persist }) => {
			let seeded = false
			for (const config of seeds) {
				if (hasSeedVersion(store, config.language, config.version)) continue
				const seed = await config.loadSeed()
				if (seedDictionary(store, seed)) seeded = true
			}
			if (seeded) await persist()
		},
	})

	return { store }
}
