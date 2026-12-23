import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMergeableStore } from 'tinybase'
import { createWsSynchronizer } from 'tinybase/synchronizers/synchronizer-ws-client'
import { WebSocket, WebSocketServer } from 'ws'
import { createSyncServer } from '#lib/app/server/syncServer'

type SyncServerHandle = ReturnType<typeof createSyncServer>
type Synchronizer = Awaited<ReturnType<typeof createWsSynchronizer>>

const syncServers: SyncServerHandle[] = []
const httpServers: Server[] = []
const synchronizers: Synchronizer[] = []
const sockets: WebSocket[] = []
const extraWebSocketServers: WebSocketServer[] = []
const tempDirectories: string[] = []

function createDatabasePath() {
	const directory = mkdtempSync(join(tmpdir(), 'langonoww-sync-'))
	tempDirectories.push(directory)
	return join(directory, 'nested', 'sync.sqlite')
}

async function listen(server: Server) {
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject)
		server.listen(0, '127.0.0.1', () => {
			server.off('error', reject)
			resolve()
		})
	})
	const address = server.address()
	if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
	return address.port
}

async function startSyncServer(databasePath = createDatabasePath()) {
	const httpServer = createServer((_request, response) => {
		response.writeHead(404)
		response.end()
	})
	httpServers.push(httpServer)
	const syncServer = createSyncServer(httpServer, { databasePath })
	syncServers.push(syncServer)
	const port = await listen(httpServer)
	return { databasePath, httpServer, syncServer, port }
}

async function connect(store: ReturnType<typeof createMergeableStore>, port: number, path: string) {
	const webSocket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
	sockets.push(webSocket)
	const synchronizer = await createWsSynchronizer(store, webSocket)
	synchronizers.push(synchronizer)
	await synchronizer.startSync()
	return synchronizer
}

function waitFor(assertion: () => void) {
	return vi.waitFor(assertion, { timeout: 5000, interval: 20 })
}

async function closeHttpServer(server: Server) {
	if (!server.listening) return
	await new Promise<void>((resolve, reject) => {
		server.close((error) => (error ? reject(error) : resolve()))
	})
}

afterEach(async () => {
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
		await new Promise<void>((resolve) => webSocketServer.close(() => resolve()))
	}
	for (const httpServer of httpServers.splice(0)) {
		await closeHttpServer(httpServer)
	}
	for (const directory of tempDirectories.splice(0)) {
		rmSync(directory, { recursive: true, force: true })
	}
})

describe('sync server', () => {
	it('synchronizes reading data between clients in both directions', async () => {
		const { port } = await startSyncServer()
		const storeA = createMergeableStore('store-a')
		const storeB = createMergeableStore('store-b')

		await connect(storeA, port, '/sync/user/1')
		await connect(storeB, port, '/sync/user/1')

		storeA.setRow('texts', 'text-1', { title: 'Hola', content: 'Hola amigo' })
		await waitFor(() => {
			expect(storeB.getRow('texts', 'text-1')).toEqual({
				title: 'Hola',
				content: 'Hola amigo',
			})
		})

		storeB.setRow('words', 'word-1', { name: 'hola', status: 'known', seen: 2 })
		await waitFor(() => {
			expect(storeA.getRow('words', 'word-1')).toEqual({
				name: 'hola',
				status: 'known',
				seen: 2,
			})
		})
	})

	it('reconciles offline edits when a client reconnects', async () => {
		const { port } = await startSyncServer()
		const storeA = createMergeableStore('store-a')
		const storeB = createMergeableStore('store-b')

		const syncA = await connect(storeA, port, '/sync/user/1')
		await connect(storeB, port, '/sync/user/1')

		storeA.setRow('texts', 'text-1', { title: 'Hola' })
		await waitFor(() => expect(storeB.getRow('texts', 'text-1')).toEqual({ title: 'Hola' }))

		await syncA.destroy()
		storeA.setRow('texts', 'offline-text', { title: 'Offline' })
		storeB.setRow('words', 'word-2', { name: 'amigo' })
		await waitFor(() => expect(storeB.getRow('words', 'word-2')).toEqual({ name: 'amigo' }))

		await connect(storeA, port, '/sync/user/1')

		await waitFor(() => {
			expect(storeA.getRow('words', 'word-2')).toEqual({ name: 'amigo' })
			expect(storeB.getRow('texts', 'offline-text')).toEqual({ title: 'Offline' })
		})

		const storeC = createMergeableStore('store-c')
		await connect(storeC, port, '/sync/user/1')
		await waitFor(() => {
			expect(storeC.getTables()).toMatchObject({
				texts: {
					'text-1': { title: 'Hola' },
					'offline-text': { title: 'Offline' },
				},
				words: {
					'word-2': { name: 'amigo' },
				},
			})
		})
	})

	it('persists each channel in its own SQLite row keyed by the channel path', async () => {
		const { databasePath, port } = await startSyncServer()
		const userOne = createMergeableStore('store-a')
		const userTwo = createMergeableStore('store-b')

		await connect(userOne, port, '/sync/user/1')
		await connect(userTwo, port, '/sync/user/2')

		userOne.setRow('texts', 'text-1', { title: 'Hola' })
		userTwo.setRow('texts', 'text-2', { title: 'Ciao' })

		await waitFor(() => {
			expect(existsSync(databasePath)).toBe(true)
		})
		await waitFor(() => {
			const db = new DatabaseSync(databasePath)
			try {
				const rows = db.prepare('SELECT _id, store FROM tinybase ORDER BY _id').all()
				expect(rows.map((row) => row._id)).toEqual(['user/1', 'user/2'])
				expect(rows.every((row) => typeof row.store === 'string')).toBe(true)
			} finally {
				db.close()
			}
		})
		await waitFor(() => {
			const db = new DatabaseSync(databasePath)
			try {
				expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
				const row = db.prepare('SELECT store FROM tinybase WHERE _id = ?').get('user/1') as
					{ store: string } | undefined
				expect(row?.store).toContain('Hola')
				const other = db.prepare('SELECT store FROM tinybase WHERE _id = ?').get('user/2') as
					{ store: string } | undefined
				expect(other?.store).toContain('Ciao')
			} finally {
				db.close()
			}
		})
	})

	it('restores persisted reading data after closing and reopening against the same SQLite file', async () => {
		const databasePath = createDatabasePath()
		const first = await startSyncServer(databasePath)
		const storeA = createMergeableStore('store-a')
		const storeB = createMergeableStore('store-b')

		await connect(storeA, first.port, '/sync/user/1')
		await connect(storeB, first.port, '/sync/user/1')

		storeA.setRow('texts', 'text-1', { title: 'Hola', content: 'Hola amigo' })
		storeA.setRow('words', 'word-1', { name: 'hola', status: 'known', seen: 2 })
		await waitFor(() => {
			expect(storeB.getRow('texts', 'text-1')).toEqual({
				title: 'Hola',
				content: 'Hola amigo',
			})
		})

		await first.syncServer.close()
		await closeHttpServer(first.httpServer)

		const second = await startSyncServer(databasePath)
		const freshStore = createMergeableStore('fresh-store')
		await connect(freshStore, second.port, '/sync/user/1')

		await waitFor(() => {
			expect(freshStore.getTables()).toMatchObject({
				texts: {
					'text-1': { title: 'Hola', content: 'Hola amigo' },
				},
				words: {
					'word-1': { name: 'hola', status: 'known', seen: 2 },
				},
			})
		})
	})

	it('leaves non-/sync upgrade requests for other listeners', async () => {
		const { httpServer, port } = await startSyncServer()
		const auxiliaryServer = new WebSocketServer({ noServer: true })
		extraWebSocketServers.push(auxiliaryServer)

		httpServer.on('upgrade', (request, socket, head) => {
			if (!request.url?.startsWith('/other')) return
			auxiliaryServer.handleUpgrade(request, socket, head, (webSocket) => {
				auxiliaryServer.emit('connection', webSocket, request)
			})
		})
		auxiliaryServer.on('connection', (webSocket) => {
			webSocket.send('handled-by-other-listener')
		})

		const otherSocket = new WebSocket(`ws://127.0.0.1:${port}/other`)
		sockets.push(otherSocket)
		const message = await new Promise<string>((resolve, reject) => {
			otherSocket.once('message', (data) => resolve(data.toString()))
			otherSocket.once('error', reject)
		})
		expect(message).toBe('handled-by-other-listener')

		const store = createMergeableStore('store-a')
		await connect(store, port, '/sync/user/1')
		store.setRow('texts', 'text-1', { title: 'Hola' })
		const otherStore = createMergeableStore('store-b')
		await connect(otherStore, port, '/sync/user/1')
		await waitFor(() => expect(otherStore.getRow('texts', 'text-1')).toEqual({ title: 'Hola' }))
	})

	it('closes connected clients and releases the upgrade listener when closed', async () => {
		const { httpServer, port, syncServer } = await startSyncServer()
		const store = createMergeableStore('store-a')
		const webSocket = new WebSocket(`ws://127.0.0.1:${port}/sync/user/1`)
		sockets.push(webSocket)
		const synchronizer = await createWsSynchronizer(store, webSocket)
		synchronizers.push(synchronizer)
		await synchronizer.startSync()

		expect(httpServer.listenerCount('upgrade')).toBe(1)

		await syncServer.close()

		expect(httpServer.listenerCount('upgrade')).toBe(0)
		await waitFor(() => {
			expect(webSocket.readyState).toBe(WebSocket.CLOSED)
		})
	})

	it('creates the parent directory for the database path', async () => {
		const databasePath = createDatabasePath()
		expect(existsSync(dirname(databasePath))).toBe(false)
		await startSyncServer(databasePath)
		expect(existsSync(dirname(databasePath))).toBe(true)
	})
})
