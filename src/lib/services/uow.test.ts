import { describe, it, expect, beforeEach } from 'vitest'
import { store } from '#lib/adapters/db'
import { uow } from './uow.svelte'

describe('tinybase uow', () => {
	beforeEach(async () => {
		store.delTables() // ensure empty store
	})

	it('rolls back uncommitted by default', async () => {
		// 'create' db objects
		await uow.execute(async ({ db }) => {
			db.addRow('words', { reader: '1', name: 'name' })
		})

		// database should be empty
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('rolls back on error', async () => {
		await expect(
			uow.execute(async ({ db }) => {
				db.addRow('words', { reader: '1', name: 'name' })
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		// database should be empty
		expect(Object.keys(store.getTable('words'))).toHaveLength(0)
	})

	it('commits data', async () => {
		// 'create' db objects
		await uow.execute(async (uow) => {
			uow.db.addRow('words', { reader: '1', name: 'name' })
			await uow.commit()
		})

		// database should have rows
		expect(Object.keys(store.getTable('words'))).not.toHaveLength(0)
	})
})
