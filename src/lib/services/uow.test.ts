import { describe, it, expect, beforeEach } from 'vitest'
import { store } from '#lib/adapters/db'
import { uow } from './uow.svelte'

describe('tinybase uow', () => {
	beforeEach(async () => {
		store.delTables() // ensure empty store
	})

	it('rolls back uncommitted by default', async () => {
		await uow.execute(async () => {
			store.addRow('words', { reader: '1', name: 'name' })
		})

		// database should be empty
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('rolls back on error', async () => {
		await expect(
			uow.execute(async () => {
				store.addRow('words', { reader: '1', name: 'name' })
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		// database should be empty
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('commits data', async () => {
		await uow.execute(async (uow) => {
			store.addRow('words', { reader: '1', name: 'name' })
			await uow.commit()
		})

		// database should have rows
		expect(Object.keys(store.getTable('words'))).not.toHaveLength(0)
	})

	it('rolls back when work throws after committing', async () => {
		await expect(
			uow.execute(async (uow) => {
				store.addRow('words', { reader: '1', name: 'name' })
				await uow.commit()
				throw new Error('after commit')
			}),
		).rejects.toThrow('after commit')

		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('does not finish a transaction when committing outside execute', async () => {
		store.startTransaction()
		store.addRow('words', { reader: '1', name: 'name' })

		await uow.commit()
		store.finishTransaction(() => true)

		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})
})
