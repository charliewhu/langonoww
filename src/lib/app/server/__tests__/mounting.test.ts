import { existsSync } from 'node:fs'
import type { Server } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import type { ViteDevServer } from 'vite'
import { createMergeableStore } from 'tinybase'
import { WebSocket, WebSocketServer } from 'ws'
import { syncServerPlugin } from '#lib/app/server/devSyncPlugin'
import { createProductionServer } from '#lib/app/server/productionServer'
import { createSyncTestHarness, waitFor } from '#lib/test-utils/sync'

const harness = createSyncTestHarness()
const {
	createDatabasePath,
	createHttpServer,
	listen,
	closeHttpServer,
	connect,
	trackSocket,
	trackWebSocketServer,
	cleanup,
} = harness

function mountDevPlugin(httpServer: Server, databasePath: string) {
	const plugin = syncServerPlugin({ databasePath })
	plugin.configureServer({ httpServer } as unknown as ViteDevServer)
}

afterEach(() => cleanup())

describe('dev sync server plugin', () => {
	it('mounts the shared sync server on /sync and persists channel data in SQLite', async () => {
		const databasePath = createDatabasePath()
		const httpServer = createHttpServer()
		mountDevPlugin(httpServer, databasePath)
		const port = await listen(httpServer)

		const storeA = createMergeableStore('store-a')
		const storeB = createMergeableStore('store-b')
		const syncA = await connect(storeA, port, '/sync/user/1')
		const syncB = await connect(storeB, port, '/sync/user/1')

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

		const restartedServer = createHttpServer()
		mountDevPlugin(restartedServer, databasePath)
		const restartedPort = await listen(restartedServer)
		const freshStore = createMergeableStore('store-fresh')
		await connect(freshStore, restartedPort, '/sync/user/1')
		await waitFor(() => {
			expect(freshStore.getTables()).toMatchObject({
				texts: { 'text-1': { title: 'Hola', content: 'Hola amigo' } },
				words: { 'word-1': { name: 'hola', status: 'known', seen: 1 } },
			})
		})
	})

	it('leaves non-/sync upgrades for other listeners', async () => {
		const httpServer = createHttpServer()
		mountDevPlugin(httpServer, createDatabasePath())
		const auxiliaryServer = trackWebSocketServer(new WebSocketServer({ noServer: true }))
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

		const otherSocket = trackSocket(new WebSocket(`ws://127.0.0.1:${port}/hmr`))
		const message = await new Promise<string>((resolve, reject) => {
			otherSocket.once('message', (data) => resolve(data.toString()))
			otherSocket.once('error', reject)
		})
		expect(message).toBe('hmr-upgrade')

		const store = createMergeableStore('store-a')
		await connect(store, port, '/sync/user/1')
		store.setRow('texts', 'text-1', { title: 'Hola' })
		const otherStore = createMergeableStore('store-b')
		await connect(otherStore, port, '/sync/user/1')
		await waitFor(() => expect(otherStore.getRow('texts', 'text-1')).toEqual({ title: 'Hola' }))
	})

	it('closes the sync server when the dev HTTP server closes', async () => {
		const httpServer = createHttpServer()
		mountDevPlugin(httpServer, createDatabasePath())
		const port = await listen(httpServer)
		const store = createMergeableStore('store-a')
		const synchronizer = await connect(store, port, '/sync/user/1')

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
			await connect(storeA, port, '/sync/user/1')
			await connect(storeB, port, '/sync/user/1')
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
		const synchronizer = await connect(store, port, '/sync/user/1')
		store.setRow('texts', 'text-1', { title: 'Hola', content: 'Hola amigo' })

		const observer = createMergeableStore('store-observer')
		await connect(observer, port, '/sync/user/1')
		await waitFor(() =>
			expect(observer.getRow('texts', 'text-1')).toEqual({
				title: 'Hola',
				content: 'Hola amigo',
			}),
		)

		await synchronizer.destroy()
		await first.close()

		await waitFor(() =>
			expect(harness.getSockets().every((socket) => socket.readyState === WebSocket.CLOSED)).toBe(
				true,
			),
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
			await connect(freshStore, secondPort, '/sync/user/1')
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
