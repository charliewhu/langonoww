import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as adapterUnitOfWork from '#lib/adapters/unitOfWork'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

function createAdapterUow(save = vi.fn(async () => {})) {
	const store = readingSchema.createReadingStoreWithSchema()
	const readers = readerRepository.createReaderRepository(store)
	return {
		store,
		save,
		uow: adapterUnitOfWork.createUnitOfWork({
			connection: { store, save },
			readers,
		}),
	}
}

describe('adapter Unit of Work', () => {
	let store: readingSchema.ReadingStore
	let save: ReturnType<typeof vi.fn<() => Promise<void>>>
	let uow: ReturnType<typeof adapterUnitOfWork.createUnitOfWork>

	beforeEach(() => {
		;({ store, save, uow } = createAdapterUow())
	})

	it('commits work automatically when it resolves', async () => {
		await uow.execute(async () => {
			store.addRow('words', { reader: '1:es', name: 'name' })
		})

		expect(Object.keys(store.getTable('words'))).not.toHaveLength(0)
		expect(save).toHaveBeenCalledTimes(1)
	})

	it('rolls back on error without saving', async () => {
		await expect(
			uow.execute(async () => {
				store.addRow('words', { reader: '1:es', name: 'name' })
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		expect(save).not.toHaveBeenCalled()
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('awaits one explicit save after committing work', async () => {
		let releaseSave!: () => void
		const saveGate = new Promise<void>((resolve) => {
			releaseSave = resolve
		})
		const saveSpy = vi.fn(async () => {
			await saveGate
		})
		const context = createAdapterUow(saveSpy)
		let completed = false
		const execution = context.uow
			.execute(async () => {
				context.store.addRow('words', { reader: '1:es', name: 'name' })
			})
			.then(() => {
				completed = true
			})

		await vi.waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1))
		expect(completed).toBe(false)

		releaseSave()
		await execution

		expect(completed).toBe(true)
		expect(saveSpy).toHaveBeenCalledTimes(1)
	})

	it('propagates explicit save errors after commit', async () => {
		const saveSpy = vi.fn(async () => {
			throw new Error('save failed')
		})
		const context = createAdapterUow(saveSpy)

		await expect(
			context.uow.execute(async () => {
				context.store.addRow('words', { reader: '1:es', name: 'name' })
			}),
		).rejects.toThrow('save failed')

		expect(saveSpy).toHaveBeenCalledTimes(1)
	})

	it('saves reading commits without changing the separate dictionary store', async () => {
		const dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema()
		dictionarySchema.seedDictionary(dictionaryStore, createSpanishDictionarySeed())
		const dictionaryBefore = dictionaryStore.getTables()

		await uow.execute(async () => {
			store.addRow('words', { reader: '1:es', name: 'hola' })
		})

		expect(save).toHaveBeenCalledTimes(1)
		expect(store.getTable('words')).toHaveProperty('0')
		expect(dictionaryStore.getTables()).toEqual(dictionaryBefore)
	})
})
