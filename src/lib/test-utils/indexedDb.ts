export type RawTables = Record<string, Record<string, unknown>>

export async function readRawTables(databaseName: string) {
	const databases = await indexedDB.databases()
	if (!databases.some((database) => database.name === databaseName)) return {}
	return new Promise<RawTables>((resolve, reject) => {
		const request = indexedDB.open(databaseName)
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
			if (!db.objectStoreNames.contains('t')) {
				db.close()
				resolve({})
				return
			}
			const transaction = db.transaction(['t'], 'readonly')
			const getAll = transaction.objectStore('t').getAll()
			let entries: [string, Record<string, unknown>][] = []
			getAll.onsuccess = () => {
				entries = (getAll.result as Array<{ k: string; v: Record<string, unknown> }>).map(
					(row) => [row.k, row.v] as const,
				)
			}
			transaction.oncomplete = () => {
				db.close()
				resolve(Object.fromEntries(entries))
			}
			transaction.onerror = transaction.onabort = () => {
				db.close()
				reject(getAll.error ?? transaction.error)
			}
		}
	})
}

export function writeRawTables(databaseName: string, tables: RawTables) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.open(databaseName, 3)
		request.onupgradeneeded = () => {
			for (const storeName of ['t', 'v', 'm']) {
				if (!request.result.objectStoreNames.contains(storeName)) {
					request.result.createObjectStore(storeName, { keyPath: 'k' })
				}
			}
		}
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
			const transaction = db.transaction(['t', 'v'], 'readwrite')
			const store = transaction.objectStore('t')
			for (const [tableName, rows] of Object.entries(tables)) {
				store.put({ k: tableName, v: rows })
			}
			transaction.oncomplete = () => {
				db.close()
				resolve()
			}
			transaction.onerror = () => {
				db.close()
				reject(transaction.error)
			}
		}
	})
}

export function deleteDatabase(databaseName: string) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(databaseName)
		request.onsuccess = () => resolve()
		request.onerror = () => reject(request.error)
		request.onblocked = () => reject(new Error(`Blocked deleting database ${databaseName}`))
	})
}
