import type { MergeableStore } from 'tinybase'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client'
import type { ISyncStatus, SyncStatus } from '#lib/services/ports'

const IDLE_PERSISTER_STATUS = 0
const DEFAULT_RETRY_INITIAL_DELAY_MS = 1000
const DEFAULT_RETRY_MAX_DELAY_MS = 30000
const DEFAULT_RETRY_FACTOR = 2

export interface SyncWebSocket {
	readonly readyState: number
	addEventListener(type: string, listener: (event: unknown) => void): void
	removeEventListener(type: string, listener: (event: unknown) => void): void
	send(data: string): void
	close(code?: number, reason?: string): void
}

export type SyncWebSocketConstructor = new (url: string) => SyncWebSocket

export interface SyncEventTarget {
	addEventListener(type: string, listener: () => void): void
	removeEventListener(type: string, listener: () => void): void
}

export interface SyncRetryOptions {
	initialDelayMs?: number
	maxDelayMs?: number
	factor?: number
	maxAttempts?: number
}

export interface SyncControllerOptions {
	store: MergeableStore
	userId: string
	url?: string
	WebSocket?: SyncWebSocketConstructor
	retry?: SyncRetryOptions
	onlineTarget?: SyncEventTarget
	visibilityTarget?: SyncEventTarget
	isOnline?: () => boolean
	isVisible?: () => boolean
}

export interface SyncController extends ISyncStatus {
	start(): void
	stop(): Promise<void>
	destroy(): Promise<void>
}

type Synchronizer = Awaited<ReturnType<typeof createWsSynchronizer>>
type TinyBaseWebSocket = Parameters<typeof createWsSynchronizer>[1]

interface Attempt {
	socket: SyncWebSocket
	phase: 'connecting' | 'open'
	syncReady: boolean
	syncTransferring: boolean
	syncError: boolean
	synchronizer?: Synchronizer
	statusListenerId?: ReturnType<Synchronizer['addStatusListener']>
	socketListeners: Array<{ type: string; listener: (event: unknown) => void }>
	disposed: boolean
}

interface BrowserGlobal {
	addEventListener?: SyncEventTarget['addEventListener']
	removeEventListener?: SyncEventTarget['removeEventListener']
	location?: { protocol: string; host: string }
	navigator?: { onLine?: boolean }
	document?: {
		visibilityState?: string
		addEventListener?: SyncEventTarget['addEventListener']
		removeEventListener?: SyncEventTarget['removeEventListener']
	}
}

const browserGlobal = globalThis as unknown as BrowserGlobal

function resolveEventTarget(
	target: SyncEventTarget | undefined,
	fallback: { addEventListener?: unknown; removeEventListener?: unknown } | undefined,
) {
	if (target) return target
	if (
		fallback &&
		typeof fallback.addEventListener === 'function' &&
		typeof fallback.removeEventListener === 'function'
	) {
		return fallback as unknown as SyncEventTarget
	}
	return undefined
}

function defaultIsOnline() {
	return browserGlobal.navigator?.onLine ?? true
}

function defaultIsVisible() {
	return browserGlobal.document?.visibilityState !== 'hidden'
}

function defaultSyncUrl(userId: string) {
	const location = browserGlobal.location
	if (!location) throw new Error('Cannot resolve the sync WebSocket URL without a browser location')
	const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
	return `${protocol}//${location.host}/sync/user/${encodeURIComponent(userId)}`
}

export function createSyncController({
	store,
	userId,
	url,
	WebSocket: WebSocketImpl,
	retry,
	onlineTarget,
	visibilityTarget,
	isOnline = defaultIsOnline,
	isVisible = defaultIsVisible,
}: SyncControllerOptions) {
	const initialDelayMs = retry?.initialDelayMs ?? DEFAULT_RETRY_INITIAL_DELAY_MS
	const maxDelayMs = retry?.maxDelayMs ?? DEFAULT_RETRY_MAX_DELAY_MS
	const factor = retry?.factor ?? DEFAULT_RETRY_FACTOR
	const maxAttempts = retry?.maxAttempts ?? Infinity

	const resolvedOnlineTarget = resolveEventTarget(onlineTarget, browserGlobal)
	const resolvedVisibilityTarget = resolveEventTarget(visibilityTarget, browserGlobal.document)

	const listeners = new Set<() => void>()
	let status: SyncStatus = 'offline'
	let started = false
	let destroyed = false
	let online = isOnline()
	let wasHidden = !isVisible()
	let eventsAttached = false
	let attempt: Attempt | undefined
	let retryTimer: ReturnType<typeof setTimeout> | undefined
	let retryAttempt = 0
	let connectivityFailed = false
	let syncFailed = false

	function notify() {
		for (const listener of [...listeners]) listener()
	}

	function isActiveAttempt(current: Attempt) {
		return !current.disposed && current === attempt
	}

	function deriveStatus() {
		if (!started) return 'offline'
		if (!online) return 'offline'
		if (!attempt) return syncFailed ? 'error' : 'offline'
		if (attempt.syncError) return 'error'
		if (attempt.phase === 'connecting') return connectivityFailed ? 'offline' : 'syncing'
		if (!attempt.syncReady) return 'syncing'
		if (attempt.syncTransferring) return 'syncing'
		return 'synced'
	}

	function recompute() {
		const nextStatus = deriveStatus()
		if (nextStatus === status) return
		status = nextStatus
		notify()
	}

	function clearRetryTimer() {
		if (retryTimer === undefined) return
		clearTimeout(retryTimer)
		retryTimer = undefined
	}

	function closeSocket(socket: SyncWebSocket) {
		try {
			socket.addEventListener('error', () => {})
		} catch {
			// Ignore listener attachment failures while tearing down.
		}
		try {
			socket.close()
		} catch {
			// Closing a socket that never opened can throw; there is nothing left to clean up.
		}
	}

	function removeSocketListeners(current: Attempt) {
		for (const { type, listener } of current.socketListeners) {
			try {
				current.socket.removeEventListener(type, listener)
			} catch {
				// Ignore listener removal failures while tearing down.
			}
		}
		current.socketListeners = []
	}

	async function disposeAttempt(current: Attempt) {
		if (current.disposed) return
		current.disposed = true
		if (current.synchronizer) {
			if (current.statusListenerId !== undefined) {
				try {
					current.synchronizer.delListener(current.statusListenerId)
				} catch {
					// The synchronizer may already be destroyed.
				}
			}
			try {
				await current.synchronizer.destroy()
			} catch {
				// Destroy failures cannot be surfaced to the Reader and there is no retry for teardown.
			}
		} else {
			closeSocket(current.socket)
		}
		removeSocketListeners(current)
	}

	function scheduleRetry() {
		if (!started || destroyed || retryTimer !== undefined) return
		if (retryAttempt >= maxAttempts) return
		const delay = Math.min(maxDelayMs, initialDelayMs * factor ** retryAttempt)
		retryAttempt += 1
		retryTimer = setTimeout(() => {
			retryTimer = undefined
			connect()
		}, delay)
	}

	function failAttempt(current: Attempt, kind: 'connectivity' | 'sync' = 'connectivity') {
		if (!isActiveAttempt(current)) return
		attempt = undefined
		void disposeAttempt(current)
		if (!started || destroyed) {
			recompute()
			return
		}
		if (!online) {
			connectivityFailed = false
			syncFailed = false
			clearRetryTimer()
			recompute()
			return
		}
		if (kind === 'sync') syncFailed = true
		else connectivityFailed = true
		scheduleRetry()
		recompute()
	}

	async function setupSynchronizer(current: Attempt) {
		let synchronizer: Synchronizer
		try {
			synchronizer = await createWsSynchronizer(
				store,
				current.socket as unknown as TinyBaseWebSocket,
				1,
				undefined,
				() => {
					if (!isActiveAttempt(current)) return
					if (!current.syncError) return
					current.syncError = false
					recompute()
				},
				() => {
					if (!isActiveAttempt(current)) return
					current.syncError = true
					recompute()
				},
			)
		} catch {
			if (isActiveAttempt(current)) failAttempt(current, 'sync')
			return
		}
		if (!isActiveAttempt(current)) {
			try {
				await synchronizer.destroy()
			} catch {
				// Ignore teardown errors for a stale connection attempt.
			}
			return
		}
		current.synchronizer = synchronizer
		current.statusListenerId = synchronizer.addStatusListener((_persister, persisterStatus) => {
			if (!isActiveAttempt(current)) return
			current.syncTransferring = persisterStatus !== IDLE_PERSISTER_STATUS
			recompute()
		})
		current.syncTransferring = synchronizer.getStatus() !== IDLE_PERSISTER_STATUS
		recompute()
		try {
			await synchronizer.startSync()
		} catch {
			if (isActiveAttempt(current)) failAttempt(current, 'sync')
			return
		}
		if (!isActiveAttempt(current)) return
		current.syncReady = true
		current.syncTransferring = synchronizer.getStatus() !== IDLE_PERSISTER_STATUS
		if (!current.syncError) {
			retryAttempt = 0
			connectivityFailed = false
			syncFailed = false
		}
		recompute()
	}

	function connect() {
		if (!started || destroyed) return
		if (!online) {
			clearRetryTimer()
			recompute()
			return
		}
		clearRetryTimer()
		const WebSocketConstructor = WebSocketImpl ?? (globalThis as { WebSocket?: unknown }).WebSocket
		let socket: SyncWebSocket
		try {
			if (typeof WebSocketConstructor !== 'function') {
				throw new Error('No WebSocket implementation available')
			}
			const targetUrl = url ?? defaultSyncUrl(userId)
			socket = new (WebSocketConstructor as SyncWebSocketConstructor)(targetUrl)
		} catch {
			connectivityFailed = true
			scheduleRetry()
			recompute()
			return
		}

		const current: Attempt = {
			socket,
			phase: 'connecting',
			syncReady: false,
			syncTransferring: false,
			syncError: false,
			socketListeners: [],
			disposed: false,
		}
		attempt = current

		const onOpen = () => {
			if (!isActiveAttempt(current)) return
			current.phase = 'open'
			current.syncTransferring = true
			connectivityFailed = false
			recompute()
			void setupSynchronizer(current)
		}
		const onClose = () => failAttempt(current)
		const onError = () => failAttempt(current)
		current.socketListeners = [
			{ type: 'open', listener: onOpen },
			{ type: 'close', listener: onClose },
			{ type: 'error', listener: onError },
		]
		for (const { type, listener } of current.socketListeners) {
			try {
				socket.addEventListener(type, listener)
			} catch {
				failAttempt(current)
				return
			}
		}
		recompute()
	}

	function retryNow() {
		if (!started || destroyed) return
		if (!online) {
			recompute()
			return
		}
		const current = attempt
		if (current && current.phase === 'open' && deriveStatus() !== 'error') return
		clearRetryTimer()
		retryAttempt = 0
		connectivityFailed = false
		syncFailed = false
		attempt = undefined
		if (current) void disposeAttempt(current)
		connect()
	}

	function handleOnline() {
		if (!started || destroyed) return
		if (!isOnline()) {
			handleOffline()
			return
		}
		online = true
		retryNow()
	}

	function handleOffline() {
		if (!started || destroyed) return
		online = false
		clearRetryTimer()
		retryAttempt = 0
		connectivityFailed = false
		syncFailed = false
		const current = attempt
		attempt = undefined
		if (current) void disposeAttempt(current)
		recompute()
	}

	function handleVisibilityChange() {
		if (!started || destroyed) return
		if (!isVisible()) {
			wasHidden = true
			return
		}
		if (!wasHidden) return
		wasHidden = false
		online = online || isOnline()
		retryNow()
	}

	function attachEvents() {
		if (eventsAttached) return
		eventsAttached = true
		resolvedOnlineTarget?.addEventListener('online', handleOnline)
		resolvedOnlineTarget?.addEventListener('offline', handleOffline)
		resolvedVisibilityTarget?.addEventListener('visibilitychange', handleVisibilityChange)
	}

	function detachEvents() {
		if (!eventsAttached) return
		eventsAttached = false
		resolvedOnlineTarget?.removeEventListener('online', handleOnline)
		resolvedOnlineTarget?.removeEventListener('offline', handleOffline)
		resolvedVisibilityTarget?.removeEventListener('visibilitychange', handleVisibilityChange)
	}

	async function stop() {
		started = false
		clearRetryTimer()
		detachEvents()
		const current = attempt
		attempt = undefined
		if (current) await disposeAttempt(current)
		retryAttempt = 0
		connectivityFailed = false
		syncFailed = false
		recompute()
	}

	return {
		getStatus: () => status,
		subscribe(listener: () => void) {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
		start() {
			if (started || destroyed) return
			started = true
			online = isOnline()
			wasHidden = !isVisible()
			retryAttempt = 0
			connectivityFailed = false
			syncFailed = false
			attachEvents()
			if (!online) {
				recompute()
				return
			}
			connect()
		},
		stop,
		async destroy() {
			if (destroyed) return
			destroyed = true
			await stop()
			listeners.clear()
		},
	}
}
