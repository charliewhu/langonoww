import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ViteDevServer } from 'vite'
import { createMergeableStore } from 'tinybase'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client'
import { WebSocket, WebSocketServer } from 'ws'
import { syncServerPlugin } from '#lib/app/server/devSyncPlugin'
import { createProductionServer } from '#lib/app/server/productionServer'

type Synchronizer = Awaited<ReturnType<typeof createWsSynchronizer>>

const httpServers: Server[] = []
const extraWebSocketServers: WebSocketServer[] = []
const synchronizers: Synchronizer[] = []
const sockets: WebSocket[] = []
const tempDirectories: string[] = []

function createDatabasePath() {
	const directory = mkdtempSync(join(tmpdir(), 'langonoww-mount-'))
	tempDirectories.push(directory)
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

async function closeHttpServer(server: Server) {
	if (!server.listening) return
	await new Promise<void>((resolve, reject) => {
		server.close((error) => (error ? reject(error) : resolve()))
	})
}

function createPlainHttpServer(
	handler: (
		request: import('node:http').IncomingMessage,
		response: import('node:http').ServerResponse,
	) => void = (_request, response) => {
		response.statusCode = 404
		response.end()
	},
) {
	const httpServer = createServer(handler)
	httpServers.push(httpServer)
	return httpServer
}

function mountDevPlugin(httpServer: Server, databasePath: string) {
	const plugin = syncServerPlugin({ databasePath })
	plugin.configureServer({ httpServer } as unknown as ViteDevServer)
}

async function connect(store: ReturnType<typeof createMergeableStore>, port: number, path: string) {
	const webSocket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
	sockets.push(webSocket)
	const synchronizer = await createWsSynchronizer(store, webSocket)
	synchronizers.push(synchronizer)
	return synchronizer
}

async function sync(store: ReturnType<typeof createMergeableStore>, port: number, path: string) {
	const synchronizer = await connect(store, port, path)
	await synchronizer.startSync()
	return synchronizer
}

function waitFor(assertion: () => void) {
	return vi.waitFor(assertion, { timeout: 5000, interval: 20 })
}

afterEach(async () => {
	await Promise.allSettled(synchronizers.splice(0).map((synchronizer) => synchronizer.destroy()))
	for (const socket of sockets.splice(0)) {
		if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
			socket.close()
		}
	}
	for (const webSocketServer of extraWebSocketServers.splice(0)) {
		await new Promise<void>((resolve) => webSocketServer.close(() => resolve()))
	}
	for (const httpServer of httpServers.splice(0)) {
		await closeHttpServer(httpServer)
	}
	for (const directory of tempDirectories.splice(0)) {
		rmSync(directory, { recursive: true, force: true })
	}
})

describe('dev sync server plugin', () => {
	it('mounts the shared sync server on /sync and persists channel data in SQLite', async () => {
		const databasePath = createDatabasePath()
		const httpServer = createPlainHttpServer()
		mountDevPlugin(httpServer, databasePath)
		const port = await listen(httpServer)

		const storeA = createMergeableStore('store-a')
		const storeB = createMergeableStore('store-b')
		const syncA = await sync(storeA, port, '/sync/user/1')
		const syncB = await sync(storeB, port, '/sync/user/1')

		storeA.setRow('texts', 'text-1', { title: 'Hola', content: 'Hola amigo' })
		await waitFor(() => {
			expect(storeB.getRow('texts', 'text-1')).toEqual({
				title: 'Hola',
				content: 'Hola amigo',
			})
		})

		storeB.setRow('words', 'word-1', { name: 'hola', status: 'known', seen: 1 })
		await waitFor(() => {
			expect(storeA.getRow('words', 'word-1')).toEqual({
				name: 'hola',
				status: 'known',
				seen: 1,
			})
		})
		await waitFor(() => {
			expect(existsSync(databasePath)).toBe(true)
		})

		await syncA.destroy()
		await syncB.destroy()
		await closeHttpServer(httpServer)

		const restartedServer = createPlainHttpServer()
		mountDevPlugin(restartedServer, databasePath)
		const restartedPort = await listen(restartedServer)
		const freshStore = createMergeableStore('store-fresh')
		await sync(freshStore, restartedPort, '/sync/user/1')
		await waitFor(() => {
			expect(freshStore.getTables()).toMatchObject({
				texts: { 'text-1': { title: 'Hola', content: 'Hola amigo' } },
				words: { 'word-1': { name: 'hola', status: 'known', seen: 1 } },
			})
		})
	})

	it('leaves non-/sync upgrades for other listeners', async () => {
		const httpServer = createPlainHttpServer()
		mountDevPlugin(httpServer, createDatabasePath())
		const auxiliaryServer = new WebSocketServer({ noServer: true })
		extraWebSocketServers.push(auxiliaryServer)
		httpServer.on('upgrade', (request, socket, head) => {
			if (!request.url?.startsWith('/hmr')) return
			auxiliaryServer.handleUpgrade(request, socket, head, (webSocket) => {
				auxiliaryServer.emit('connection', webSocket, request)
			})
		})
		auxiliaryServer.on('connection', (webSocket) => {
			webSocket.send('hmr-upgrade')
		})
		const port = await listen(httpServer)

		const otherSocket = new WebSocket(`ws://127.0.0.1:${port}/hmr`)
		sockets.push(otherSocket)
		const message = await new Promise<string>((resolve, reject) => {
			otherSocket.once('message', (data) => resolve(data.toString()))
			otherSocket.once('error', reject)
		})
		expect(message).toBe('hmr-upgrade')

		const store = createMergeableStore('store-a')
		await sync(store, port, '/sync/user/1')
		store.setRow('texts', 'text-1', { title: 'Hola' })
		const otherStore = createMergeableStore('store-b')
		await sync(otherStore, port, '/sync/user/1')
		await waitFor(() => expect(otherStore.getRow('texts', 'text-1')).toEqual({ title: 'Hola' }))
	})

	it('closes the sync server when the dev HTTP server closes', async () => {
		const httpServer = createPlainHttpServer()
		mountDevPlugin(httpServer, createDatabasePath())
		const port = await listen(httpServer)
		const store = createMergeableStore('store-a')
		const synchronizer = await sync(store, port, '/sync/user/1')

		expect(httpServer.listenerCount('upgrade')).toBe(1)
		await synchronizer.destroy()
		await closeHttpServer(httpServer)

		await waitFor(() => {
			expect(httpServer.listenerCount('upgrade')).toBe(0)
		})
	})
})

describe('production server', () => {
	it('serves non-sync requests through the app handler and mounts sync on /sync', async () => {
		const server = createProductionServer({
			handler: (request, response) => {
				response.setHeader('content-type', 'text/plain')
				response.end(`handled ${request.method} ${request.url}`)
			},
			databasePath: createDatabasePath(),
		})
		const port = await server.listen({ port: 0, host: '127.0.0.1' })
		try {
			const response = await fetch(`http://127.0.0.1:${port}/es/texts`)
			expect(response.status).toBe(200)
			expect(await response.text()).toBe('handled GET /es/texts')

			const storeA = createMergeableStore('store-a')
			const storeB = createMergeableStore('store-b')
			await sync(storeA, port, '/sync/user/1')
			await sync(storeB, port, '/sync/user/1')
			storeA.setRow('texts', 'text-1', { title: 'Hola' })
			await waitFor(() => expect(storeB.getRow('texts', 'text-1')).toEqual({ title: 'Hola' }))
		} finally {
			await server.close()
		}
	})

	it('closes clients, releases the port and flushes sync data on close', async () => {
		const databasePath = createDatabasePath()
		const first = createProductionServer({
			handler: (_request, response) => {
				response.end('ok')
			},
			databasePath,
		})
		const port = await first.listen({ port: 0, host: '127.0.0.1' })
		const store = createMergeableStore('store-a')
		const synchronizer = await sync(store, port, '/sync/user/1')
		store.setRow('texts', 'text-1', { title: 'Hola', content: 'Hola amigo' })

		const observer = createMergeableStore('store-observer')
		await sync(observer, port, '/sync/user/1')
		await waitFor(() =>
			expect(observer.getRow('texts', 'text-1')).toEqual({
				title: 'Hola',
				content: 'Hola amigo',
			}),
		)

		await synchronizer.destroy()
		await first.close()

		await waitFor(() =>
			expect(sockets.every((socket) => socket.readyState === WebSocket.CLOSED)).toBe(true),
		)
		await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toThrow()

		const second = createProductionServer({
			handler: (_request, response) => {
				response.end('ok')
			},
			databasePath,
		})
		const secondPort = await second.listen({ port, host: '127.0.0.1' })
		try {
			expect(secondPort).toBe(port)
			const freshStore = createMergeableStore('store-fresh')
			await sync(freshStore, secondPort, '/sync/user/1')
			await waitFor(() =>
				expect(freshStore.getRow('texts', 'text-1')).toEqual({
					title: 'Hola',
					content: 'Hola amigo',
				}),
			)
		} finally {
			await second.close()
		}
	})
})
