import type { SyncStatus } from '#lib/services/ports'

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
