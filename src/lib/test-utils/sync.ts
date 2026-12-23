import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import type { MergeableStore } from 'tinybase'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client'
import { WebSocket, type WebSocketServer } from 'ws'
import { createSyncServer } from '#lib/app/server/syncServer'

export type SyncServerHandle = ReturnType<typeof createSyncServer>
export type Synchronizer = Awaited<ReturnType<typeof createWsSynchronizer>>
type RequestHandler = (request: IncomingMessage, response: ServerResponse) => void

const defaultHandler: RequestHandler = (_request, response) => {
	response.writeHead(404)
	response.end()
}

export function waitFor(assertion: () => void) {
	return vi.waitFor(assertion, { timeout: 5000, interval: 20 })
}

export function createSyncTestHarness() {
	const httpServers: Server[] = []
	const syncServers: SyncServerHandle[] = []
	const synchronizers: Synchronizer[] = []
	const sockets: WebSocket[] = []
	const extraWebSocketServers: WebSocketServer[] = []
	const controllers: Array<{ destroy(): Promise<unknown> }> = []
	const tempDirectories: string[] = []

	function createDatabasePath({ nested = false }: { nested?: boolean } = {}) {
		const directory = mkdtempSync(join(tmpdir(), 'langonoww-sync-'))
		tempDirectories.push(directory)
		return join(directory, ...(nested ? ['nested'] : []), 'sync.sqlite')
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

	async function closeHttpServer(server: Server) {
		if (!server.listening) return
		await new Promise<void>((resolve, reject) => {
			server.close((error) => (error ? reject(error) : resolve()))
		})
	}

	function createHttpServer(handler: RequestHandler = defaultHandler) {
		const httpServer = createServer(handler)
		httpServers.push(httpServer)
		return httpServer
	}

	async function startSyncServer(databasePath = createDatabasePath(), port = 0) {
		const httpServer = createHttpServer()
		const syncServer = createSyncServer(httpServer, { databasePath })
		syncServers.push(syncServer)
		const listeningPort = await listen(httpServer, port)
		return { databasePath, httpServer, syncServer, port: listeningPort }
	}

	async function stopSyncServer(handle: { httpServer: Server; syncServer: SyncServerHandle }) {
		await handle.syncServer.close()
		await closeHttpServer(handle.httpServer)
	}

	function trackSocket(socket: WebSocket) {
		sockets.push(socket)
		return socket
	}

	function trackWebSocketServer(server: WebSocketServer) {
		extraWebSocketServers.push(server)
		return server
	}

	function trackController<T extends { destroy(): Promise<unknown> }>(controller: T) {
		controllers.push(controller)
		return controller
	}

	async function connect(store: MergeableStore, port: number, path: string) {
		const webSocket = trackSocket(new WebSocket(`ws://127.0.0.1:${port}${path}`))
		const synchronizer = await createWsSynchronizer(store, webSocket)
		synchronizers.push(synchronizer)
		await synchronizer.startSync()
		return synchronizer
	}

	async function cleanup() {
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
			await closeHttpServer(httpServer)
		}
		for (const directory of tempDirectories.splice(0)) {
			rmSync(directory, { recursive: true, force: true })
		}
	}

	return {
		createDatabasePath,
		listen,
		closeHttpServer,
		createHttpServer,
		startSyncServer,
		stopSyncServer,
		trackSocket,
		trackWebSocketServer,
		trackController,
		connect,
		cleanup,
		getSockets: () => sockets,
	}
}
