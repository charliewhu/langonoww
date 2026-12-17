import { createStoreWithSchema, seedDefaults, type TinybaseStore } from '#lib/adapters/db'
import { createUow } from '#lib/services/uow'

export function createTestTablesHandle(store: TinybaseStore) {
	return {
		get current() {
			return store.getTables()
		},
	}
}

export function createTestUow(store = createStoreWithSchema()) {
	seedDefaults(store)
	return { store, uow: createUow(store, createTestTablesHandle(store)) }
}
