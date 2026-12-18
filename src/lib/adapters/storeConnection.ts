import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import type { OptionalSchemas, Store } from 'tinybase/with-schemas'

function readPersistedTableNames(databaseName: string) {
	return new Promise<string[]>((resolve) => {
		const request = indexedDB.open(databaseName)
		request.onerror = () => resolve([])
		request.onsuccess = () => {
			const database = request.result
			if (!database.objectStoreNames.contains('t')) {
				database.close()
				resolve([])
				return
			}
			const transaction = database.transaction('t', 'readonly')
			const keysRequest = transaction.objectStore('t').getAllKeys()
			let names: string[] = []
			keysRequest.onsuccess = () => {
				names = keysRequest.result.filter((key): key is string => typeof key === 'string')
			}
			transaction.oncomplete = () => {
				database.close()
				resolve(names)
			}
			transaction.onerror = transaction.onabort = () => {
				database.close()
				resolve([])
			}
		}
	})
}

export async function connectPersistedStore<Schemas extends OptionalSchemas>({
	createStore,
	databaseName,
	errorMessage,
	initialize,
}: {
	createStore: () => Store<Schemas>
	databaseName: string
	errorMessage: string
	initialize?: (connection: {
		store: Store<Schemas>
		persist: () => Promise<unknown>
		getPersistedTableNames: () => Promise<string[]>
	}) => Promise<void>
}) {
	const store = createStore()
	const persister = createIndexedDbPersister(store, databaseName)
	const persist = () => persister.save()
	const getPersistedTableNames = () => readPersistedTableNames(databaseName)

	try {
		await persister.load()
		await initialize?.({ store, persist, getPersistedTableNames })
	} catch (error) {
		console.error(errorMessage, error)
		throw error
	}

	return { store, persist }
}
