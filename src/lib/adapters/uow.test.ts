import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
	createDictionaryStoreWithSchema,
	createStoreWithSchema,
	seedDefaults,
	seedDictionary,
	type ReadingStore,
} from '#lib/adapters/db'
import { appReadingDefaults } from '#lib/composition/defaults'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'
import { createTestUow } from '#lib/test-utils/uow'

describe('tinybase uow', () => {
	let store: ReadingStore
	let uow: ReturnType<typeof createTestUow>['uow']

	beforeEach(() => {
		;({ store, uow } = createTestUow())
	})

	it('exposes only the Reader repository and transaction scope', () => {
		expect('dictionaries' in uow).toEqual(false)
	})

	it('commits work automatically when it resolves', async () => {
		await uow.execute(async () => {
			store.addRow('words', { reader: '1:es', name: 'name' })
		})

		// database should have rows
		expect(Object.keys(store.getTable('words'))).not.toHaveLength(0)
	})

	it('rolls back on error', async () => {
		await expect(
			uow.execute(async () => {
				store.addRow('words', { reader: '1:es', name: 'name' })
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		// database should be empty
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('persists exactly once when work resolves', async () => {
		const persist = vi.fn(async () => {})
		const persistedStore = createStoreWithSchema()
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

	it('does not persist rolled back changes', async () => {
		const persist = vi.fn(async () => {})
		const persistedStore = createStoreWithSchema()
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

	it('wires repositories to the given reading and dictionary stores', () => {
		const store = createStoreWithSchema()
		const dictionaryStore = createDictionaryStoreWithSchema()
		seedDefaults(store, appReadingDefaults())
		const { uow: wiredUow } = createTestUow(store, dictionaryStore)

		store.setRow('words', 'word-1', { reader: '1:es', name: 'hola' })

		expect(wiredUow.readers.get('1:es')?.words.map((word) => word.name)).toEqual(['hola'])
	})

	it('persists reading commits without changing the separate dictionary store', async () => {
		const readingStore = createStoreWithSchema()
		const dictionaryStore = createDictionaryStoreWithSchema()
		seedDefaults(readingStore, appReadingDefaults())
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
