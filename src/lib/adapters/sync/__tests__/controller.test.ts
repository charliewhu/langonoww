import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMergeableStore } from 'tinybase'
import { WebSocket, WebSocketServer } from 'ws'
import { createSyncController } from '#lib/adapters/sync/controller'
import type { SyncStatus } from '#lib/services/ports'
import { createSyncTestHarness, waitFor } from '#lib/test-utils/sync'

type Controller = ReturnType<typeof createSyncController>

const harness = createSyncTestHarness()
const {
	createDatabasePath,
	createHttpServer,
	listen,
	startSyncServer,
	stopSyncServer,
	connect,
	trackWebSocketServer,
	trackController,
	cleanup,
} = harness

function waitForStatus(controller: Controller, status: SyncStatus) {
	return vi.waitFor(() => expect(controller.getStatus()).toBe(status), {
		timeout: 5000,
		interval: 20,
	})
}

function createEventTarget() {
	const listeners = new Map<string, Set<() => void>>()
	return {
		addEventListener(type: string, listener: () => void) {
			const set = listeners.get(type) ?? new Set()
			set.add(listener)
			listeners.set(type, set)
		},
		removeEventListener(type: string, listener: () => void) {
			listeners.get(type)?.delete(listener)
		},
		dispatch(type: string) {
			for (const listener of [...(listeners.get(type) ?? [])]) listener()
		},
	}
}

function createHangingWebSocketClass() {
	const created: Array<{ closed: boolean; readyState: number }> = []
	class HangingWebSocket {
		readyState = 0
		closed = false
		#listeners = new Map<string, Set<(event: unknown) => void>>()

		constructor() {
			created.push(this)
		}

		addEventListener(type: string, listener: (event: unknown) => void) {
			const set = this.#listeners.get(type) ?? new Set()
			set.add(listener)
			this.#listeners.set(type, set)
		}

		removeEventListener(type: string, listener: (event: unknown) => void) {
			this.#listeners.get(type)?.delete(listener)
		}

		send() {}

		close() {
			this.closed = true
			this.readyState = 3
		}
	}
	return { HangingWebSocket, created }
}

async function reservePort() {
	const server = createHttpServer()
	const port = await listen(server)
	await harness.closeHttpServer(server)
	return port
}

afterEach(() => cleanup())

describe('sync controller', () => {
	it('syncs data in both directions and reports syncing then synced', async () => {
		const { port } = await startSyncServer()
		const serverStore = createMergeableStore('server-store')
		await connect(serverStore, port, '/sync/user/1')

		const store = createMergeableStore('local-store')
		store.setRow('texts', 'text-1', { title: 'Hola' })
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 20, maxDelayMs: 50 },
			}),
		)
		const statuses: SyncStatus[] = []
		expect(controller.getStatus()).toBe('offline')
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		expect(controller.getStatus()).toBe('syncing')
		await waitForStatus(controller, 'synced')

		await waitFor(() => {
			expect(serverStore.getRow('texts', 'text-1')).toEqual({ title: 'Hola' })
		})

		serverStore.setRow('words', 'word-1', { name: 'hola' })
		await waitFor(() => {
			expect(store.getRow('words', 'word-1')).toEqual({ name: 'hola' })
		})
		await waitForStatus(controller, 'synced')

		expect(statuses).toContain('syncing')
		expect(statuses.at(-1)).toBe('synced')
		expect(statuses).not.toContain('error')
	})

	it('reports offline and reconciles local edits after reconnecting', async () => {
		const { port } = await startSyncServer()
		const remoteStore = createMergeableStore('remote-store')
		await connect(remoteStore, port, '/sync/user/1')
		const onlineTarget = createEventTarget()
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 10, maxDelayMs: 20 },
				onlineTarget,
			}),
		)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		await waitForStatus(controller, 'synced')

		onlineTarget.dispatch('offline')
		expect(controller.getStatus()).toBe('offline')

		store.setRow('texts', 'offline-text', { title: 'Offline' })
		remoteStore.setRow('words', 'word-remote', { name: 'amigo' })
		expect(controller.getStatus()).toBe('offline')

		onlineTarget.dispatch('online')
		await waitForStatus(controller, 'synced')
		await waitFor(() => {
			expect(remoteStore.getRow('texts', 'offline-text')).toEqual({ title: 'Offline' })
			expect(store.getRow('words', 'word-remote')).toEqual({ name: 'amigo' })
		})
		expect(statuses).toContain('offline')
		expect(statuses.at(-1)).toBe('synced')
	})

	it('reports offline and retries until the server becomes reachable', async () => {
		const port = await reservePort()
		const databasePath = createDatabasePath()
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 10, maxDelayMs: 30 },
			}),
		)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		expect(controller.getStatus()).toBe('syncing')
		await waitForStatus(controller, 'offline')

		store.setRow('texts', 'local-text', { title: 'Local' })

		await startSyncServer(databasePath, port)
		await waitForStatus(controller, 'synced')
		expect(statuses).toContain('offline')
		expect(statuses).not.toContain('error')

		const freshStore = createMergeableStore('fresh-store')
		await connect(freshStore, port, '/sync/user/1')
		await waitFor(() => {
			expect(freshStore.getRow('texts', 'local-text')).toEqual({ title: 'Local' })
		})
	})

	it('recovers from a server outage and uploads changes made while disconnected', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${first.port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 10, maxDelayMs: 30 },
			}),
		)

		controller.start()
		await waitForStatus(controller, 'synced')

		await stopSyncServer(first)
		await waitForStatus(controller, 'offline')

		store.setRow('texts', 'outage-text', { title: 'Outage' })

		await startSyncServer(databasePath, first.port)
		await waitForStatus(controller, 'synced')

		const freshStore = createMergeableStore('fresh-store')
		await connect(freshStore, first.port, '/sync/user/1')
		await waitFor(() => {
			expect(freshStore.getRow('texts', 'outage-text')).toEqual({ title: 'Outage' })
		})
	})

	it('retries immediately on the browser online event without waiting for backoff', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const onlineTarget = createEventTarget()
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${first.port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				onlineTarget,
			}),
		)

		controller.start()
		await waitForStatus(controller, 'synced')
		await stopSyncServer(first)
		await waitForStatus(controller, 'offline')

		await startSyncServer(databasePath, first.port)
		onlineTarget.dispatch('online')
		await waitForStatus(controller, 'synced')
	})

	it('starts offline and retries immediately when the network probe comes back online', async () => {
		const { port } = await startSyncServer()
		const onlineTarget = createEventTarget()
		let online = false
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				onlineTarget,
				isOnline: () => online,
			}),
		)

		controller.start()
		expect(controller.getStatus()).toBe('offline')

		online = true
		onlineTarget.dispatch('online')
		await waitForStatus(controller, 'synced')
	})

	it('stays offline when the online event fires but the network probe still reports offline', async () => {
		const { port } = await startSyncServer()
		const onlineTarget = createEventTarget()
		const createdSockets: WebSocket[] = []
		class TrackingWebSocket extends WebSocket {
			constructor(url: string) {
				super(url)
				createdSockets.push(this)
			}
		}
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket: TrackingWebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				onlineTarget,
				isOnline: () => false,
			}),
		)

		controller.start()
		onlineTarget.dispatch('online')
		await new Promise((resolve) => setTimeout(resolve, 30))

		expect(controller.getStatus()).toBe('offline')
		expect(createdSockets).toHaveLength(0)
	})

	it('retries a hung connecting attempt immediately on the online event', async () => {
		const onlineTarget = createEventTarget()
		const { HangingWebSocket, created } = createHangingWebSocketClass()
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: 'ws://127.0.0.1:1/sync/user/1',
				WebSocket: HangingWebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				onlineTarget,
			}),
		)

		controller.start()
		expect(controller.getStatus()).toBe('syncing')
		expect(created).toHaveLength(1)

		onlineTarget.dispatch('online')

		expect(created).toHaveLength(2)
		expect(created[0]?.closed).toBe(true)
		expect(controller.getStatus()).toBe('syncing')
	})

	it('retries a hung connecting attempt immediately when a hidden tab becomes visible', async () => {
		const visibilityTarget = createEventTarget()
		let visible = true
		const { HangingWebSocket, created } = createHangingWebSocketClass()
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: 'ws://127.0.0.1:1/sync/user/1',
				WebSocket: HangingWebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				visibilityTarget,
				isVisible: () => visible,
			}),
		)

		controller.start()
		expect(created).toHaveLength(1)

		visible = false
		visibilityTarget.dispatch('visibilitychange')
		expect(created).toHaveLength(1)

		visible = true
		visibilityTarget.dispatch('visibilitychange')

		expect(created).toHaveLength(2)
		expect(created[0]?.closed).toBe(true)
		expect(controller.getStatus()).toBe('syncing')
	})

	it('retries immediately when a hidden tab becomes visible', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const visibilityTarget = createEventTarget()
		let visible = true
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${first.port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				visibilityTarget,
				isVisible: () => visible,
			}),
		)

		controller.start()
		await waitForStatus(controller, 'synced')
		await stopSyncServer(first)
		await waitForStatus(controller, 'offline')

		await startSyncServer(databasePath, first.port)
		visible = false
		visibilityTarget.dispatch('visibilitychange')
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(controller.getStatus()).toBe('offline')

		visible = true
		visibilityTarget.dispatch('visibilitychange')
		await waitForStatus(controller, 'synced')
	})

	it('reports offline when the WebSocket constructor fails and keeps retrying quietly', async () => {
		const created: string[] = []
		class FailingWebSocket {
			constructor(url: string) {
				created.push(url)
				throw new Error('server unavailable')
			}
		}
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: 'ws://127.0.0.1:1/sync/user/1',
				WebSocket: FailingWebSocket as unknown as typeof WebSocket,
				retry: { initialDelayMs: 10, maxDelayMs: 10, maxAttempts: 2 },
			}),
		)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		await waitForStatus(controller, 'offline')
		expect(created).toHaveLength(1)
		await waitFor(() => expect(created).toHaveLength(3))
		expect(controller.getStatus()).toBe('offline')
		expect(statuses).not.toContain('error')

		store.setRow('texts', 'local-text', { title: 'Local' })
		expect(store.getRow('texts', 'local-text')).toEqual({ title: 'Local' })
	})

	it('reports a synchronizer error while keeping local data usable', async () => {
		const httpServer = createHttpServer()
		const port = await listen(httpServer)
		const silentServer = trackWebSocketServer(new WebSocketServer({ noServer: true }))
		httpServer.on('upgrade', (request, socket, head) => {
			silentServer.handleUpgrade(request, socket, head, (webSocket) => {
				silentServer.emit('connection', webSocket, request)
			})
		})

		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
			}),
		)

		controller.start()
		await waitForStatus(controller, 'error')
		store.setRow('texts', 'local-text', { title: 'Local' })
		expect(store.getRow('texts', 'local-text')).toEqual({ title: 'Local' })
		await waitForStatus(controller, 'error')
	})

	it('replaces an open attempt in error on immediate retry', async () => {
		const httpServer = createHttpServer()
		const port = await listen(httpServer)
		const silentServer = trackWebSocketServer(new WebSocketServer({ noServer: true }))
		httpServer.on('upgrade', (request, socket, head) => {
			silentServer.handleUpgrade(request, socket, head, (webSocket) => {
				silentServer.emit('connection', webSocket, request)
			})
		})
		const onlineTarget = createEventTarget()
		const createdSockets: WebSocket[] = []
		class TrackingWebSocket extends WebSocket {
			constructor(url: string) {
				super(url)
				createdSockets.push(this)
			}
		}

		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket: TrackingWebSocket,
				retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
				onlineTarget,
			}),
		)

		controller.start()
		await waitForStatus(controller, 'error')
		expect(createdSockets).toHaveLength(1)

		onlineTarget.dispatch('online')
		await waitFor(() => expect(createdSockets).toHaveLength(2))
		await waitFor(() => expect(createdSockets[0]?.readyState).not.toBe(WebSocket.OPEN))
	})

	it('stops retrying after the configured attempt limit', async () => {
		const port = await reservePort()
		const createdSockets: WebSocket[] = []
		class TrackingWebSocket extends WebSocket {
			constructor(url: string) {
				super(url)
				createdSockets.push(this)
			}
		}
		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket: TrackingWebSocket,
				retry: { initialDelayMs: 5, maxDelayMs: 5, maxAttempts: 2 },
			}),
		)

		controller.start()
		await waitForStatus(controller, 'offline')
		await new Promise((resolve) => setTimeout(resolve, 100))
		expect(createdSockets.length).toBe(3)
		expect(controller.getStatus()).toBe('offline')
	})

	it('cleans up retry timers and sockets on stop and destroy', async () => {
		const port = await reservePort()
		const createdSockets: WebSocket[] = []
		class TrackingWebSocket extends WebSocket {
			constructor(url: string) {
				super(url)
				createdSockets.push(this)
			}
		}

		const store = createMergeableStore('local-store')
		const controller = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${port}/sync/user/1`,
				WebSocket: TrackingWebSocket,
				retry: { initialDelayMs: 5, maxDelayMs: 10 },
			}),
		)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		await waitForStatus(controller, 'offline')
		await controller.stop()
		expect(controller.getStatus()).toBe('offline')
		const socketCountAfterStop = createdSockets.length
		const statusCountAfterStop = statuses.length

		await new Promise((resolve) => setTimeout(resolve, 80))
		expect(createdSockets.length).toBe(socketCountAfterStop)
		expect(statuses.length).toBe(statusCountAfterStop)

		const { port: livePort } = await startSyncServer()
		const liveController = trackController(
			createSyncController({
				store,
				userId: '1',
				url: `ws://127.0.0.1:${livePort}/sync/user/1`,
				WebSocket: TrackingWebSocket,
				retry: { initialDelayMs: 5, maxDelayMs: 10 },
			}),
		)
		liveController.start()
		await waitForStatus(liveController, 'synced')
		const liveSocket = createdSockets.at(-1)!
		await liveController.destroy()
		expect(liveController.getStatus()).toBe('offline')
		await waitFor(() => {
			expect(liveSocket.readyState).toBe(WebSocket.CLOSED)
		})
		const socketCountAfterDestroy = createdSockets.length
		await new Promise((resolve) => setTimeout(resolve, 80))
		expect(createdSockets.length).toBe(socketCountAfterDestroy)
	})
})
