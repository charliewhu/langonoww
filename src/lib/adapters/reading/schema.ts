import { createMergeableStore, createStore } from 'tinybase/with-schemas'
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
	return createMergeableStore().setTablesSchema(readingTablesSchema)
}

function createLegacyReadingStoreWithSchema() {
	return createStore().setTablesSchema(readingTablesSchema)
}

export type ReadingStore = ReturnType<typeof createReadingStoreWithSchema>

export interface ReadingConnection {
	readonly store: ReadingStore
	save(): Promise<unknown>
}

const MERGEABLE_OBJECT_STORE = 'm'
// Legacy TinyBase IndexedDbPersister stores tables in object store `t` and values in `v`.
const LEGACY_TABLES_OBJECT_STORE = 't'
// Keys TinyBase writes inside mergeable object store `m` for tables and values content.
const MERGEABLE_CONTENT_TABLES_KEY = 't'
const MERGEABLE_CONTENT_VALUES_KEY = 'v'
const LOCAL_READING_DATA_TABLES = ['readers', 'texts', 'text_words', 'words']

async function readObjectStoreEntries(databaseName: string, objectStoreName: string) {
	if (typeof indexedDB === 'undefined') return undefined

	return new Promise<Record<string, unknown> | undefined>((resolve) => {
		let settled = false
		const finish = (value: Record<string, unknown> | undefined) => {
			if (settled) return
			settled = true
			resolve(value)
		}

		const warnReadFailure = (reason: string, error?: unknown) => {
			console.warn(
				`Failed to read IndexedDB object store "${objectStoreName}" from "${databaseName}": ${reason}`,
				...(error === undefined ? [] : [error]),
			)
		}

		try {
			const request = indexedDB.open(databaseName)
			request.onblocked = () => {
				warnReadFailure('open was blocked')
				finish(undefined)
			}
			request.onerror = () => {
				warnReadFailure('open failed', request.error)
				finish(undefined)
			}
			request.onsuccess = () => {
				const db = request.result
				if (settled) {
					db.close()
					return
				}
				try {
					if (!db.objectStoreNames.contains(objectStoreName)) {
						db.close()
						finish(undefined)
						return
					}
					const transaction = db.transaction([objectStoreName], 'readonly')
					const getAll = transaction.objectStore(objectStoreName).getAll()
					let entries: Array<{ k: string; v: unknown }> = []
					getAll.onsuccess = () => {
						entries = getAll.result as Array<{ k: string; v: unknown }>
					}
					transaction.oncomplete = () => {
						db.close()
						finish(Object.fromEntries(entries.map(({ k, v }) => [k, v])))
					}
					transaction.onerror = transaction.onabort = () => {
						warnReadFailure('transaction failed', transaction.error ?? getAll.error)
						db.close()
						finish(undefined)
					}
				} catch (error) {
					warnReadFailure('read setup threw', error)
					db.close()
					finish(undefined)
				}
			}
		} catch (error) {
			warnReadFailure('open threw', error)
			finish(undefined)
		}
	})
}

function hasPersistedMergeableMetadata(entries: Record<string, unknown> | undefined) {
	return (
		entries !== undefined &&
		(Object.prototype.hasOwnProperty.call(entries, MERGEABLE_CONTENT_TABLES_KEY) ||
			Object.prototype.hasOwnProperty.call(entries, MERGEABLE_CONTENT_VALUES_KEY))
	)
}

function hasMergeableReadingTables(tablesStamp: unknown) {
	if (!Array.isArray(tablesStamp)) return false
	const tables = tablesStamp[0]
	if (tables === null || typeof tables !== 'object') return false
	return LOCAL_READING_DATA_TABLES.some((tableName) => {
		const tableStamp = (tables as Record<string, unknown>)[tableName]
		if (!Array.isArray(tableStamp)) return false
		const rows = tableStamp[0]
		return rows !== null && typeof rows === 'object' && Object.keys(rows).length > 0
	})
}

async function loadLegacyReadingTablesIfNeeded(store: ReadingStore, databaseName: string) {
	const mergeableEntries = await readObjectStoreEntries(databaseName, MERGEABLE_OBJECT_STORE)
	if (hasPersistedMergeableMetadata(mergeableEntries)) return

	const legacyStore = createLegacyReadingStoreWithSchema()
	const legacyPersister = createIndexedDbPersister(legacyStore, databaseName)
	await legacyPersister.load()
	const tables = legacyStore.getTables()
	if (Object.keys(tables).length > 0) store.setTables(tables)
}

async function connectReadingStore(databaseName: string) {
	const store = createReadingStoreWithSchema()
	const persister = createIndexedDbPersister(store, databaseName)

	try {
		await persister.load()
		await loadLegacyReadingTablesIfNeeded(store, databaseName)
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

export async function hasExistingLocalReadingData() {
	if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return false

	try {
		const databases = await indexedDB.databases()
		if (!databases?.some((database) => database.name === READING_DATABASE_NAME)) return false
	} catch {
		return false
	}

	const legacyTables = await readObjectStoreEntries(
		READING_DATABASE_NAME,
		LEGACY_TABLES_OBJECT_STORE,
	)
	const hasLegacyData =
		legacyTables !== undefined &&
		Object.entries(legacyTables).some(
			([tableName, rows]) =>
				LOCAL_READING_DATA_TABLES.includes(tableName) &&
				rows !== null &&
				typeof rows === 'object' &&
				Object.keys(rows).length > 0,
		)
	if (hasLegacyData) return true

	const mergeableEntries = await readObjectStoreEntries(
		READING_DATABASE_NAME,
		MERGEABLE_OBJECT_STORE,
	)
	return hasMergeableReadingTables(mergeableEntries?.[MERGEABLE_CONTENT_TABLES_KEY])
}
