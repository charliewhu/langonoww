import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import {
	createReadingStoreWithSchema,
	seedDefaults,
	type ReadingStore,
} from '#lib/adapters/reading/schema'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { createTestUow, testReadingDefaults } from '#lib/test-utils/uow'

describe('tinybase uow', () => {
	let store: ReadingStore
	let uow: ReturnType<typeof createTestUow>['uow']

	beforeEach(() => {
		;({ store, uow } = createTestUow())
	})

	it('commits work automatically when it resolves', async () => {
		await uow.execute(async () => {
			store.addRow('words', { reader: '1:es', name: 'name' })
		})

		expect(Object.keys(store.getTable('words'))).not.toHaveLength(0)
	})

	it('rolls back on error without persisting', async () => {
		const persist = vi.fn(async () => {})
		const persistedStore = createReadingStoreWithSchema()
		const persistedUow = createTestUow(
			persistedStore,
			createDictionaryStoreWithSchema(),
			persist,
		).uow

		await expect(
			persistedUow.execute(async () => {
				persistedStore.addRow('words', { reader: '1:es', name: 'name' })
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		expect(persist).not.toHaveBeenCalled()
		expect(Object.keys(persistedStore.getTable('words'))).toHaveLength(0)
	})

	it('persists exactly once when work resolves', async () => {
		const persist = vi.fn(async () => {})
		const persistedStore = createReadingStoreWithSchema()
		const persistedUow = createTestUow(
			persistedStore,
			createDictionaryStoreWithSchema(),
			persist,
		).uow

		await persistedUow.execute(async () => {
			persistedStore.addRow('words', { reader: '1:es', name: 'name' })
			persistedStore.addRow('words', { reader: '1:es', name: 'other' })
		})

		expect(persist).toHaveBeenCalledTimes(1)
	})

	it('persists reading commits without changing the separate dictionary store', async () => {
		const readingStore = createReadingStoreWithSchema()
		const dictionaryStore = createDictionaryStoreWithSchema()
		seedDefaults(readingStore, testReadingDefaults)
		seedDictionary(dictionaryStore, createSpanishDictionarySeed())
		const dictionaryBefore = dictionaryStore.getTables()
		const persist = vi.fn(async () => {})
		const persistedUow = createTestUow(readingStore, dictionaryStore, persist).uow

		await persistedUow.execute(async () => {
			readingStore.addRow('words', { reader: '1:es', name: 'hola' })
		})

		expect(persist).toHaveBeenCalledTimes(1)
		expect(readingStore.getTable('words')).toHaveProperty('0')
		expect(dictionaryStore.getTables()).toEqual(dictionaryBefore)
	})
})
