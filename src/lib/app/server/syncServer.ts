import { mkdirSync } from 'node:fs'
import type { IncomingMessage, Server } from 'node:http'
import { dirname } from 'node:path'
import type { Duplex } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'
import { createMergeableStore } from 'tinybase'
import { createCustomPersister } from 'tinybase/persisters'
import type { Persists } from 'tinybase/persisters'
import { createWsServer } from 'tinybase/synchronizers/synchronizer-ws-server'
import { WebSocketServer } from 'ws'

const SYNC_PATH_PREFIX = '/sync'
const DATABASE_PATH_ENV = 'SYNC_DATABASE_PATH'
const DEFAULT_DATABASE_PATH = 'db/sync.sqlite'
const DATABASE_TABLE = 'tinybase'
// TinyBase declares Persists as a const enum, which cannot be read as a value under verbatimModuleSyntax.
const MERGEABLE_STORE_ONLY: Persists.MergeableStoreOnly = 2

export interface SyncServerOptions {
	databasePath?: string
}

function resolveDatabasePath(databasePath: string | undefined) {
	return databasePath ?? process.env[DATABASE_PATH_ENV] ?? DEFAULT_DATABASE_PATH
}

function channelUrlFor(requestUrl: string | undefined) {
	if (!requestUrl) return undefined
	if (!requestUrl.startsWith(SYNC_PATH_PREFIX)) return undefined
	const rest = requestUrl.slice(SYNC_PATH_PREFIX.length)
	if (rest !== '' && !rest.startsWith('/') && !rest.startsWith('?')) return undefined
	if (rest === '') return '/'
	return rest.startsWith('/') ? rest : `/${rest}`
}

function openDatabase(databasePath: string) {
	if (databasePath !== ':memory:') {
		mkdirSync(dirname(databasePath), { recursive: true })
	}
	const database = new DatabaseSync(databasePath)
	database.exec('PRAGMA journal_mode = WAL')
	database.exec(
		`CREATE TABLE IF NOT EXISTS ${DATABASE_TABLE} (_id TEXT PRIMARY KEY, store TEXT NOT NULL)`,
	)
	return database
}

export function createSyncServer(httpServer: Server, options: SyncServerOptions = {}) {
	const databasePath = resolveDatabasePath(options.databasePath)
	const database = openDatabase(databasePath)
	const selectStoredContent = database.prepare(`SELECT store FROM ${DATABASE_TABLE} WHERE _id = ?`)
	const upsertStoredContent = database.prepare(
		`INSERT INTO ${DATABASE_TABLE} (_id, store) VALUES (?, ?) ON CONFLICT(_id) DO UPDATE SET store = excluded.store`,
	)

	function createChannelPersister(pathId: string) {
		const store = createMergeableStore()
		return createCustomPersister(
			store,
			async () => {
				const row = selectStoredContent.get(pathId) as { store: string | null } | undefined
				if (!row?.store) return undefined
				return JSON.parse(row.store)
			},
			async (getContent) => {
				upsertStoredContent.run(pathId, JSON.stringify(getContent()))
			},
			() => undefined,
			() => {},
			undefined,
			MERGEABLE_STORE_ONLY,
		)
	}

	const webSocketServer = new WebSocketServer({ noServer: true })
	const wsServer = createWsServer(webSocketServer, {
		createPersisterForPath: createChannelPersister,
	})

	const handleUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
		const channelUrl = channelUrlFor(request.url)
		if (!channelUrl) return
		request.url = channelUrl
		webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
			webSocketServer.emit('connection', webSocket, request)
		})
	}

	httpServer.on('upgrade', handleUpgrade)

	let closing: Promise<void> | undefined
	const close = () => {
		if (!closing) {
			closing = (async () => {
				httpServer.off('upgrade', handleUpgrade)
				try {
					await wsServer.destroy()
				} finally {
					database.close()
				}
			})()
		}
		return closing
	}

	return { close }
}
