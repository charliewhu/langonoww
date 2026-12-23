import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { createMergeableStore } from 'tinybase'
import { WebSocket, WebSocketServer } from 'ws'
import { createSyncTestHarness, waitFor } from '#lib/test-utils/sync'

const harness = createSyncTestHarness()
const {
	createDatabasePath,
	startSyncServer,
	stopSyncServer,
	connect,
	trackSocket,
	trackWebSocketServer,
	cleanup,
} = harness

afterEach(() => cleanup())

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

		await stopSyncServer(first)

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
		const auxiliaryServer = trackWebSocketServer(new WebSocketServer({ noServer: true }))

		httpServer.on('upgrade', (request, socket, head) => {
			if (!request.url?.startsWith('/other')) return
			auxiliaryServer.handleUpgrade(request, socket, head, (webSocket) => {
				auxiliaryServer.emit('connection', webSocket, request)
			})
		})
		auxiliaryServer.on('connection', (webSocket) => {
			webSocket.send('handled-by-other-listener')
		})

		const otherSocket = trackSocket(new WebSocket(`ws://127.0.0.1:${port}/other`))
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
		await connect(store, port, '/sync/user/1')
		const webSocket = harness.getSockets().at(-1)!

		expect(httpServer.listenerCount('upgrade')).toBe(1)

		await syncServer.close()

		expect(httpServer.listenerCount('upgrade')).toBe(0)
		await waitFor(() => {
			expect(webSocket.readyState).toBe(WebSocket.CLOSED)
		})
	})

	it('creates the parent directory for the database path', async () => {
		const databasePath = createDatabasePath({ nested: true })
		expect(existsSync(dirname(databasePath))).toBe(false)
		await startSyncServer(databasePath)
		expect(existsSync(dirname(databasePath))).toBe(true)
	})
})
