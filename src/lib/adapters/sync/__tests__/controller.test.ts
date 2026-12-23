import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMergeableStore } from 'tinybase'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client'
import { WebSocket, WebSocketServer } from 'ws'
import { createSyncServer } from '#lib/app/server/syncServer'
import type { SyncStatus } from '#lib/services/ports'
import { createSyncController } from '#lib/adapters/sync/controller'

type SyncServerHandle = ReturnType<typeof createSyncServer>
type Synchronizer = Awaited<ReturnType<typeof createWsSynchronizer>>
type Controller = ReturnType<typeof createSyncController>

const httpServers: Server[] = []
const syncServers: SyncServerHandle[] = []
const synchronizers: Synchronizer[] = []
const sockets: WebSocket[] = []
const extraWebSocketServers: WebSocketServer[] = []
const controllers: Controller[] = []
const directories: string[] = []

function createDatabasePath() {
	const directory = mkdtempSync(join(tmpdir(), 'langonoww-controller-'))
	directories.push(directory)
	return join(directory, 'sync.sqlite')
}

async function listen(server: Server, port = 0) {
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject)
		server.listen(port, '127.0.0.1', () => {
			server.off('error', reject)
			resolve()
		})
	})
	const address = server.address()
	if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
	return address.port
}

async function startSyncServer(databasePath = createDatabasePath(), port = 0) {
	const httpServer = createServer((_request, response) => {
		response.writeHead(404)
		response.end()
	})
	httpServers.push(httpServer)
	const syncServer = createSyncServer(httpServer, { databasePath })
	syncServers.push(syncServer)
	const listeningPort = await listen(httpServer, port)
	return { databasePath, httpServer, syncServer, port: listeningPort }
}

async function stopSyncServer(handle: { httpServer: Server; syncServer: SyncServerHandle }) {
	await handle.syncServer.close()
	await new Promise<void>((resolve) => handle.httpServer.close(() => resolve()))
}

async function connectRaw(store: ReturnType<typeof createMergeableStore>, port: number) {
	const webSocket = new WebSocket(`ws://127.0.0.1:${port}/sync/user/1`)
	sockets.push(webSocket)
	const synchronizer = await createWsSynchronizer(store, webSocket)
	synchronizers.push(synchronizer)
	await synchronizer.startSync()
	return synchronizer
}

function waitFor(assertion: () => void) {
	return vi.waitFor(assertion, { timeout: 5000, interval: 20 })
}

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

async function reservePort() {
	const server = createServer()
	const port = await listen(server)
	await new Promise<void>((resolve) => server.close(() => resolve()))
	return port
}

afterEach(async () => {
	await Promise.allSettled(controllers.splice(0).map((controller) => controller.destroy()))
	await Promise.allSettled(synchronizers.splice(0).map((synchronizer) => synchronizer.destroy()))
	for (const socket of sockets.splice(0)) {
		if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
			socket.close()
		}
	}
	for (const syncServer of syncServers.splice(0)) {
		await syncServer.close().catch(() => {})
	}
	for (const webSocketServer of extraWebSocketServers.splice(0)) {
		for (const client of webSocketServer.clients) client.terminate()
		await new Promise<void>((resolve) => webSocketServer.close(() => resolve()))
	}
	for (const httpServer of httpServers.splice(0)) {
		if (!httpServer.listening) continue
		await new Promise<void>((resolve) => httpServer.close(() => resolve()))
	}
	for (const directory of directories.splice(0)) {
		rmSync(directory, { recursive: true, force: true })
	}
})

describe('sync controller', () => {
	it('syncs data in both directions and reports syncing then synced', async () => {
		const { port } = await startSyncServer()
		const serverStore = createMergeableStore('server-store')
		await connectRaw(serverStore, port)

		const store = createMergeableStore('local-store')
		store.setRow('texts', 'text-1', { title: 'Hola' })
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 20, maxDelayMs: 50 },
		})
		controllers.push(controller)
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
		await connectRaw(remoteStore, port)
		const onlineTarget = createEventTarget()
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 10, maxDelayMs: 20 },
			onlineTarget,
		})
		controllers.push(controller)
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

	it('reports error and retries until the server becomes reachable', async () => {
		const port = await reservePort()
		const databasePath = createDatabasePath()
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 10, maxDelayMs: 30 },
		})
		controllers.push(controller)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		expect(controller.getStatus()).toBe('syncing')
		await waitForStatus(controller, 'error')

		store.setRow('texts', 'local-text', { title: 'Local' })

		await startSyncServer(databasePath, port)
		await waitForStatus(controller, 'synced')
		expect(statuses).toContain('error')

		const freshStore = createMergeableStore('fresh-store')
		await connectRaw(freshStore, port)
		await waitFor(() => {
			expect(freshStore.getRow('texts', 'local-text')).toEqual({ title: 'Local' })
		})
	})

	it('recovers from a server outage and uploads changes made while disconnected', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${first.port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 10, maxDelayMs: 30 },
		})
		controllers.push(controller)

		controller.start()
		await waitForStatus(controller, 'synced')

		await stopSyncServer(first)
		await waitForStatus(controller, 'error')

		store.setRow('texts', 'outage-text', { title: 'Outage' })

		await startSyncServer(databasePath, first.port)
		await waitForStatus(controller, 'synced')

		const freshStore = createMergeableStore('fresh-store')
		await connectRaw(freshStore, first.port)
		await waitFor(() => {
			expect(freshStore.getRow('texts', 'outage-text')).toEqual({ title: 'Outage' })
		})
	})

	it('retries immediately on the browser online event without waiting for backoff', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const onlineTarget = createEventTarget()
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${first.port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
			onlineTarget,
		})
		controllers.push(controller)

		controller.start()
		await waitForStatus(controller, 'synced')
		await stopSyncServer(first)
		await waitForStatus(controller, 'error')

		await startSyncServer(databasePath, first.port)
		onlineTarget.dispatch('online')
		await waitForStatus(controller, 'synced')
	})

	it('starts offline and retries immediately when the network comes back', async () => {
		const { port } = await startSyncServer()
		const onlineTarget = createEventTarget()
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
			onlineTarget,
			isOnline: () => false,
		})
		controllers.push(controller)

		controller.start()
		expect(controller.getStatus()).toBe('offline')

		onlineTarget.dispatch('online')
		await waitForStatus(controller, 'synced')
	})

	it('retries immediately when a hidden tab becomes visible', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const visibilityTarget = createEventTarget()
		let visible = true
		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${first.port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
			visibilityTarget,
			isVisible: () => visible,
		})
		controllers.push(controller)

		controller.start()
		await waitForStatus(controller, 'synced')
		await stopSyncServer(first)
		await waitForStatus(controller, 'error')

		await startSyncServer(databasePath, first.port)
		visible = false
		visibilityTarget.dispatch('visibilitychange')
		await new Promise((resolve) => setTimeout(resolve, 30))
		expect(controller.getStatus()).toBe('error')

		visible = true
		visibilityTarget.dispatch('visibilitychange')
		await waitForStatus(controller, 'synced')
	})

	it('reports a synchronizer error while keeping local data usable', async () => {
		const httpServer = createServer((_request, response) => {
			response.writeHead(404)
			response.end()
		})
		httpServers.push(httpServer)
		const port = await listen(httpServer)
		const silentServer = new WebSocketServer({ noServer: true })
		extraWebSocketServers.push(silentServer)
		httpServer.on('upgrade', (request, socket, head) => {
			silentServer.handleUpgrade(request, socket, head, (webSocket) => {
				silentServer.emit('connection', webSocket, request)
			})
		})

		const store = createMergeableStore('local-store')
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket,
			retry: { initialDelayMs: 60_000, maxDelayMs: 60_000 },
		})
		controllers.push(controller)

		controller.start()
		await waitForStatus(controller, 'error')
		store.setRow('texts', 'local-text', { title: 'Local' })
		expect(store.getRow('texts', 'local-text')).toEqual({ title: 'Local' })
		await waitForStatus(controller, 'error')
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
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket: TrackingWebSocket,
			retry: { initialDelayMs: 5, maxDelayMs: 5, maxAttempts: 2 },
		})
		controllers.push(controller)

		controller.start()
		await waitForStatus(controller, 'error')
		await new Promise((resolve) => setTimeout(resolve, 100))
		expect(createdSockets.length).toBe(3)
		expect(controller.getStatus()).toBe('error')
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
		const controller = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${port}/sync/user/1`,
			WebSocket: TrackingWebSocket,
			retry: { initialDelayMs: 5, maxDelayMs: 10 },
		})
		controllers.push(controller)
		const statuses: SyncStatus[] = []
		controller.subscribe(() => statuses.push(controller.getStatus()))

		controller.start()
		await waitForStatus(controller, 'error')
		await controller.stop()
		expect(controller.getStatus()).toBe('offline')
		const socketCountAfterStop = createdSockets.length
		const statusCountAfterStop = statuses.length

		await new Promise((resolve) => setTimeout(resolve, 80))
		expect(createdSockets.length).toBe(socketCountAfterStop)
		expect(statuses.length).toBe(statusCountAfterStop)

		const { port: livePort } = await startSyncServer()
		const liveController = createSyncController({
			store,
			userId: '1',
			url: `ws://127.0.0.1:${livePort}/sync/user/1`,
			WebSocket: TrackingWebSocket,
			retry: { initialDelayMs: 5, maxDelayMs: 10 },
		})
		controllers.push(liveController)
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
