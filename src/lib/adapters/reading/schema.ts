import { createStore } from 'tinybase/with-schemas'
import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'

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

export function createReadingStoreWithSchema() {
	return createStore().setTablesSchema(readingTablesSchema)
}

export type ReadingStore = ReturnType<typeof createReadingStoreWithSchema>

export interface ReadingConnection {
	readonly store: ReadingStore
	save(): Promise<unknown>
}

async function connectReadingStore(databaseName: string) {
	const store = createReadingStoreWithSchema()
	const persister = createIndexedDbPersister(store, databaseName)

	try {
		await persister.load()
	} catch (error) {
		console.error('Failed to initialize database:', error)
		throw error
	}

	return { store, save: () => persister.save() }
}

export function openReadingStore() {
	return connectReadingStore(READING_DATABASE_NAME)
}

// Test-only database-name override for isolated browser integration tests.
export function openReadingStoreAtDatabase(databaseName: string) {
	return connectReadingStore(databaseName)
}

const LOCAL_READING_DATA_TABLES = ['readers', 'texts', 'text_words', 'words']

export async function hasExistingLocalReadingData() {
	if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false

	try {
		const databases = await indexedDB.databases()
		if (!databases?.some((database) => database.name === READING_DATABASE_NAME)) return false
	} catch {
		return false
	}

	return new Promise<boolean>((resolve) => {
		let settled = false
		const finish = (value: boolean) => {
			if (settled) return
			settled = true
			resolve(value)
		}

		try {
			const request = indexedDB.open(READING_DATABASE_NAME)
			request.onblocked = () => finish(false)
			request.onerror = () => finish(false)
			request.onsuccess = () => {
				const db = request.result
				try {
					if (!db.objectStoreNames.contains('t')) {
						db.close()
						finish(false)
						return
					}
					const transaction = db.transaction(['t'], 'readonly')
					const getAll = transaction.objectStore('t').getAll()
					let entries: Array<{ k: string; v: Record<string, unknown> }> = []
					getAll.onsuccess = () => {
						entries = getAll.result as Array<{ k: string; v: Record<string, unknown> }>
					}
					transaction.oncomplete = () => {
						db.close()
						finish(
							entries.some(
								({ k, v }) =>
									LOCAL_READING_DATA_TABLES.includes(k) &&
									v !== null &&
									typeof v === 'object' &&
									Object.keys(v).length > 0,
							),
						)
					}
					transaction.onerror = transaction.onabort = () => {
						db.close()
						finish(false)
					}
				} catch {
					db.close()
					finish(false)
				}
			}
		} catch {
			finish(false)
		}
	})
}
