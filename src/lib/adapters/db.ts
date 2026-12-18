import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import { createStore } from 'tinybase/with-schemas'
import {
	DEFAULT_LANGUAGE_CODE,
	DEFAULT_READER_ID,
	DEFAULT_USER,
	supportedLanguages,
} from '#lib/app/languages'
import { readerIdFor } from '#lib/domain'
import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'
import seedJson from '../dictionary/spanish-en.seed.json'

const spanishDictionarySeed = seedJson as SpanishDictionarySeed

export const tablesSchema = {
	users: {
		id: { type: 'string' },
	},
	languages: {
		code: { type: 'string' },
		name: { type: 'string' },
	},
	readers: {
		id: { type: 'string' },
		user: { type: 'string' },
		language: { type: 'string' },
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

export function seedDefaults(store: TinybaseStore) {
	if (!store.hasRow('users', DEFAULT_USER.id)) {
		store.setRow('users', DEFAULT_USER.id, { id: DEFAULT_USER.id })
	}

	for (const language of supportedLanguages()) {
		if (!store.hasRow('languages', language.code)) {
			store.setRow('languages', language.code, { code: language.code, name: language.name })
		}
	}

	if (!store.hasRow('readers', DEFAULT_READER_ID)) {
		store.setRow('readers', DEFAULT_READER_ID, {
			id: DEFAULT_READER_ID,
			user: DEFAULT_USER.id,
			language: DEFAULT_LANGUAGE_CODE,
		})
	}
}

export function migrateLegacyData(store: TinybaseStore) {
	const readerId = readerIdFor(DEFAULT_USER.id, DEFAULT_LANGUAGE_CODE)
	const scopedReaderIds = new Set<string>()
	const legacyReaderIds = new Set<string>()

	for (const [id, row] of Object.entries(store.getTable('readers'))) {
		if (row.user && row.language) {
			scopedReaderIds.add(id)
			if (row.id) scopedReaderIds.add(row.id)
		} else {
			legacyReaderIds.add(id)
			if (row.id) legacyReaderIds.add(row.id)
		}
	}

	const isLegacyReader = (id: string | undefined) =>
		id !== readerId && (legacyReaderIds.has(id ?? '') || !scopedReaderIds.has(id ?? ''))

	for (const [id, row] of Object.entries(store.getTable('texts'))) {
		if (isLegacyReader(row.reader)) {
			store.setCell('texts', id, 'reader', readerId)
		}
	}

	for (const [id, row] of Object.entries(store.getTable('words'))) {
		if (isLegacyReader(row.reader)) {
			store.setCell('words', id, 'reader', readerId)
		}
	}

	for (const [id, row] of Object.entries(store.getTable('readers'))) {
		if (!row.user || !row.language) {
			store.delRow('readers', id)
		}
	}

	seedDefaults(store)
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

export function initializeStore(store: TinybaseStore) {
	migrateLegacyData(store)
	seedDictionary(store)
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

	initializeStore(store)
	await persister.save()

	return { store, persist: () => persister.save() }
}
