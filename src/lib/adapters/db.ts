import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import { createStore } from 'tinybase/with-schemas'
import {
	DEFAULT_LANGUAGE_CODE,
	DEFAULT_READER_ID,
	DEFAULT_USER_ID,
	Language,
	readerIdFor,
} from '#lib/domain'

// The pre-language-aware app stored all reading data under reader id '1'.
const LEGACY_READER_ID = '1'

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
} as const

export function createStoreWithSchema() {
	return createStore().setTablesSchema(tablesSchema)
}

export type TinybaseStore = ReturnType<typeof createStoreWithSchema>

export function seedDefaults(store: TinybaseStore) {
	if (!store.hasRow('users', DEFAULT_USER_ID)) {
		store.setRow('users', DEFAULT_USER_ID, { id: DEFAULT_USER_ID })
	}

	for (const language of Language.catalog()) {
		if (!store.hasRow('languages', language.code)) {
			store.setRow('languages', language.code, { code: language.code, name: language.name })
		}
	}

	if (!store.hasRow('readers', DEFAULT_READER_ID)) {
		store.setRow('readers', DEFAULT_READER_ID, {
			id: DEFAULT_READER_ID,
			user: DEFAULT_USER_ID,
			language: DEFAULT_LANGUAGE_CODE,
		})
	}
}

export function migrateLegacyData(store: TinybaseStore) {
	const readerId = readerIdFor(DEFAULT_USER_ID, DEFAULT_LANGUAGE_CODE)

	for (const [id, row] of Object.entries(store.getTable('texts'))) {
		if (row.reader === LEGACY_READER_ID) {
			store.setCell('texts', id, 'reader', readerId)
		}
	}

	for (const [id, row] of Object.entries(store.getTable('words'))) {
		if (row.reader === LEGACY_READER_ID) {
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

export async function openPersistedStore() {
	const store = createStoreWithSchema()
	const persister = createIndexedDbPersister(store, 'langonoww')

	try {
		await persister.startAutoPersisting()
	} catch (error) {
		console.error('Failed to initialize database:', error)
		throw error
	}

	migrateLegacyData(store)

	return store
}
