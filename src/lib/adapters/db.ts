import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import { createStore } from 'tinybase/with-schemas'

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
} as const

export function createStoreWithSchema() {
	return createStore().setTablesSchema(tablesSchema)
}

export type TinybaseStore = ReturnType<typeof createStoreWithSchema>

export function seedDefaultReader(store: TinybaseStore) {
	// TODO: remove hack, only 1 user with 1 language for now
	store.setRow('readers', '1', { id: '1' })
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

	return store
}
