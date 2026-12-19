import * as persistedStore from '#lib/adapters/persistedStore'

export * from '#lib/adapters/readingStore'
export * from '#lib/adapters/dictionaryStore'
export const openPersistedStore = persistedStore.openPersistedStore
export type OpenPersistedStoreOptions = persistedStore.OpenPersistedStoreOptions
