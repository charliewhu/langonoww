import { createStore } from 'tinybase/with-schemas'
import {
	DEFAULT_LANGUAGE_CODE,
	DEFAULT_READER_ID,
	DEFAULT_USER,
	supportedLanguages,
} from '#lib/app/languages'
import { readerIdFor } from '#lib/domain'
import { connectPersistedStore } from './storeConnection'

export const READING_DATABASE_NAME = 'langonoww'

export const readingTablesSchema = {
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

const readingTableNames = new Set(Object.keys(readingTablesSchema))

export function createStoreWithSchema() {
	return createStore().setTablesSchema(readingTablesSchema)
}

export type TinybaseStore = ReturnType<typeof createStoreWithSchema>
export type ReadingStore = TinybaseStore

export function seedDefaults(store: ReadingStore) {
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

export function migrateLegacyData(store: ReadingStore) {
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

export interface OpenReadingStoreOptions {
	databaseName?: string
}

export async function openReadingStore({
	databaseName = READING_DATABASE_NAME,
}: OpenReadingStoreOptions = {}) {
	return connectPersistedStore({
		createStore: createStoreWithSchema,
		databaseName,
		errorMessage: 'Failed to initialize database:',
		initialize: async ({ store, persist, getPersistedTableNames }) => {
			const persistedTableNames = await getPersistedTableNames()
			const hasStaleTables = persistedTableNames.some((name) => !readingTableNames.has(name))
			const before = JSON.stringify(store.getTables())
			migrateLegacyData(store)
			const changed = JSON.stringify(store.getTables()) !== before
			if (changed || hasStaleTables) await persist()
		},
	})
}
