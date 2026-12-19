export type RawTables = Record<string, Record<string, unknown>>

export function readRawTables(databaseName: string) {
	return new Promise<RawTables>((resolve, reject) => {
		const request = indexedDB.open(databaseName)
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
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
