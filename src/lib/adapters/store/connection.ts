import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import type { OptionalSchemas, Store } from 'tinybase/with-schemas'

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
	}) => Promise<void>
}) {
	const store = createStore()
	const persister = createIndexedDbPersister(store, databaseName)
	const persist = () => persister.save()

	try {
		await persister.load()
		await initialize?.({ store, persist })
	} catch (error) {
		console.error(errorMessage, error)
		throw error
	}

	return { store, persist }
}
