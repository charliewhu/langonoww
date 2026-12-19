import { createStore } from 'tinybase/with-schemas'
import type { Language, User } from '#lib/domain'
import * as storeConnection from '#lib/adapters/storeConnection'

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
		lastNewlyKnownWordIds: { type: 'string', default: '[]' },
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
	return createStore().setTablesSchema(readingTablesSchema)
}

export type TinybaseStore = ReturnType<typeof createStoreWithSchema>
export type ReadingStore = TinybaseStore

export interface ReadingDefaults {
	readonly user: User
	readonly defaultLanguage: Language
	readonly languages: readonly Language[]
	readonly defaultReaderId: string
}

export function seedDefaults(store: ReadingStore, defaults: ReadingDefaults) {
	if (!store.hasRow('users', defaults.user.id)) {
		store.setRow('users', defaults.user.id, { id: defaults.user.id })
	}

	for (const language of defaults.languages) {
		if (!store.hasRow('languages', language.code)) {
			store.setRow('languages', language.code, { code: language.code, name: language.name })
		}
	}

	if (!store.hasRow('readers', defaults.defaultReaderId)) {
		store.setRow('readers', defaults.defaultReaderId, {
			id: defaults.defaultReaderId,
			user: defaults.user.id,
			language: defaults.defaultLanguage.code,
		})
	}
}

export interface OpenReadingStoreOptions {
	databaseName?: string
	defaults: ReadingDefaults
}

export async function openReadingStore({
	databaseName = READING_DATABASE_NAME,
	defaults,
}: OpenReadingStoreOptions) {
	return storeConnection.connectPersistedStore({
		createStore: createStoreWithSchema,
		databaseName,
		errorMessage: 'Failed to initialize database:',
		initialize: async ({ store, persist }) => {
			const before = JSON.stringify(store.getTables())
			seedDefaults(store, defaults)
			if (JSON.stringify(store.getTables()) !== before) await persist()
		},
	})
}
