import { createStore } from 'tinybase/with-schemas'
import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'

export const DICTIONARY_DATABASE_PREFIX = 'langonoww-dictionary'

export function dictionaryDatabaseNameFor(languageCode: string) {
	return `${DICTIONARY_DATABASE_PREFIX}-${languageCode}`
}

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

export interface DictionarySeedSpec {
	readonly language: string
	readonly version: number
	readonly loadSeed: () => Promise<DictionarySeed>
}

export function assertDictionarySeedMatches(
	seed: DictionarySeed,
	expected: { readonly language: string; readonly version: number },
) {
	if (seed.language !== expected.language) {
		throw new Error(`Dictionary seed language mismatch for ${expected.language}: ${seed.language}`)
	}
	if (seed.version !== expected.version) {
		throw new Error(
			`Dictionary seed version mismatch for ${expected.language}: expected ${expected.version}, got ${seed.version}`,
		)
	}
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
	seed: DictionarySeedSpec
}

function hasSeedVersion(store: DictionaryStore, language: string, version: number) {
	return store.getRow('dictionaries', language)?.version === version
}

function hasStoredDictionary(store: DictionaryStore, language: string) {
	return typeof store.getRow('dictionaries', language)?.version === 'number'
}

export async function openDictionaryStore({
	databaseName,
	seed: seedConfig,
}: OpenDictionaryStoreOptions) {
	const store = createDictionaryStoreWithSchema()
	const persister = createIndexedDbPersister(
		store,
		databaseName ?? dictionaryDatabaseNameFor(seedConfig.language),
	)

	await persister.load()
	if (!hasSeedVersion(store, seedConfig.language, seedConfig.version)) {
		let seed: DictionarySeed
		try {
			seed = await seedConfig.loadSeed()
		} catch (error) {
			if (hasStoredDictionary(store, seedConfig.language)) {
				return { store, refreshPending: true }
			}
			throw error
		}
		assertDictionarySeedMatches(seed, seedConfig)
		if (seedDictionary(store, seed)) await persister.save()
	}

	return { store, refreshPending: false }
}
