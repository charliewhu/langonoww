import type { ISyncStatus, SyncStatus } from '#lib/services/ports'

export function createStaticSyncStatus(initialStatus: SyncStatus = 'offline') {
	const status = initialStatus
	const listeners = new Set<() => void>()

	return {
		getStatus: () => status,
		subscribe(listener: () => void) {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
	}
}

export function createSyncService(sync: ISyncStatus = createStaticSyncStatus()) {
	return {
		getStatus: () => sync.getStatus(),
		subscribe: (listener: () => void) => sync.subscribe(listener),
	}
}
