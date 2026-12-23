import { describe, expect, it, vi } from 'vitest'
import type { ISyncStatus, SyncStatus } from '#lib/services/ports'
import { createTestServices } from '#lib/test-utils/services'

describe('sync status service', () => {
	it('reports offline when no sync source is injected', () => {
		const { services } = createTestServices()

		expect(services.sync.getStatus()).toEqual('offline')
	})

	it('exposes the injected sync status and subscription through services', () => {
		let status: SyncStatus = 'syncing'
		const sourceListeners = new Set<() => void>()
		const sync: ISyncStatus = {
			getStatus: () => status,
			subscribe(listener) {
				sourceListeners.add(listener)
				return () => sourceListeners.delete(listener)
			},
		}
		const { services } = createTestServices({ sync })
		const listener = vi.fn()

		const unsubscribe = services.sync.subscribe(listener)
		status = 'synced'
		for (const sourceListener of sourceListeners) sourceListener()

		expect(services.sync.getStatus()).toEqual('synced')
		expect(listener).toHaveBeenCalledTimes(1)

		unsubscribe()
		status = 'error'
		for (const sourceListener of sourceListeners) sourceListener()

		expect(listener).toHaveBeenCalledTimes(1)
	})
})
