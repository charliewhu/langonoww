import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as bootstrap from '#lib/app/bootstrap'
import * as session from '#lib/app/session'
import * as domain from '#lib/domain'
import * as readingSchema from '#lib/adapters/reading/schema'
import {
	deleteDatabase,
	readRawTables,
	writeRawTables,
	type RawTables,
} from '#lib/test-utils/indexedDb'

const USER_KEY = 'langonoww.user'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

const legacyReadingTables: RawTables = {
	users: { '1': { id: '1' } },
	languages: { es: { code: 'es', name: 'Spanish' } },
	readers: { '1:es': { id: '1:es', user: '1', language: 'es' } },
	texts: {
		'text-1': {
			reader: '1:es',
			title: 'legacy',
			content: 'hola amigo',
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
			lastNewlyKnownWordIds: '["word-hola"]',
		},
	},
	words: {
		'word-hola': { reader: '1:es', name: 'hola', status: 'known', seen: 4 },
		'word-amigo': { reader: '1:es', name: 'amigo', status: 'difficult', seen: 2 },
	},
	text_words: {
		'tw-0': { text: 'text-1', word: 'word-hola', name: 'hola', order: 0 },
		'tw-1': { text: 'text-1', name: ' ', order: 1 },
		'tw-2': { text: 'text-1', word: 'word-amigo', name: 'amigo', order: 2 },
	},
}

function trackDatabase(prefix: string) {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const trackedDatabases = new Set<string>()

beforeEach(async () => {
	localStorage.clear()
	await deleteDatabase(readingSchema.READING_DATABASE_NAME)
})

afterEach(async () => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	localStorage.clear()
	await deleteDatabase(readingSchema.READING_DATABASE_NAME)
	for (const databaseName of trackedDatabases) {
		await deleteDatabase(databaseName)
	}
	trackedDatabases.clear()
})

function createFakeOpenRequest(event: 'blocked' | 'error') {
	const request = {} as IDBOpenDBRequest
	queueMicrotask(() => {
		if (event === 'blocked') request.onblocked?.(new Event('blocked') as IDBVersionChangeEvent)
		else request.onerror?.(new Event('error'))
	})
	return request
}

describe('session User resolution', () => {
	it('generates and persists a UUID for a fresh install, then reuses it', async () => {
		const first = await session.resolveCurrentUser()

		expect(first.id).toMatch(UUID_PATTERN)
		expect(localStorage.getItem(USER_KEY)).toEqual(first.id)
		expect(first.id).not.toEqual('1')

		const second = await session.resolveCurrentUser()
		expect(second.id).toEqual(first.id)
	})

	it('reuses a stored User id even when no reading data exists yet', async () => {
		localStorage.setItem(USER_KEY, 'stored-user')

		const user = await session.resolveCurrentUser()

		expect(user.id).toEqual('stored-user')
		expect(localStorage.getItem(USER_KEY)).toEqual('stored-user')
	})

	it('adopts legacy User 1 when existing local reading data is present and keeps it accessible through bootstrap', async () => {
		await writeRawTables(readingSchema.READING_DATABASE_NAME, legacyReadingTables)

		const user = await session.resolveCurrentUser()

		expect(user.id).toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual('1')

		const { services } = await bootstrap.bootstrap({ user, sync: false })
		const ensured = await services.reader.ensureReader(spanish)
		const reader = services.reader.getReader(spanish)

		expect(ensured.id).toEqual('1:es')
		expect(reader).toBeDefined()
		if (!reader) throw new Error('Reader not found')
		expect(reader.texts.map((text) => text.title)).toEqual(['legacy'])
		expect(reader.texts[0].completed).toEqual(true)
		expect(reader.texts[0].completionCount).toEqual(2)
		expect(reader.texts[0].firstCompletedAt).toEqual(100)
		expect(reader.texts[0].lastCompletedAt).toEqual(200)
		expect(reader.texts[0].lastNewlyKnownWordIds).toEqual(['word-hola'])
		expect(reader.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hola', 'known', 4],
			['amigo', 'difficult', 2],
		])
		expect(await readRawTables(readingSchema.READING_DATABASE_NAME)).toEqual(legacyReadingTables)
	})

	it('adopts legacy User 1 when persisted mergeable reading data is present', async () => {
		const { store, save } = await readingSchema.openReadingStoreAtDatabase(
			readingSchema.READING_DATABASE_NAME,
		)
		store.setRow('users', '1', { id: '1' })
		store.setRow('languages', 'es', { code: 'es', name: 'Spanish' })
		store.setRow('readers', '1:es', { id: '1:es', user: '1', language: 'es' })
		store.setRow('words', 'word-1', {
			reader: '1:es',
			name: 'hola',
			status: 'known',
			seen: 2,
		})
		await save()

		const user = await session.resolveCurrentUser()

		expect(user.id).toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual('1')
	})

	it('resolves a fresh persisted UUID when IndexedDB is unavailable', async () => {
		vi.stubGlobal('indexedDB', {})

		const user = await session.resolveCurrentUser()

		expect(user.id).toMatch(UUID_PATTERN)
		expect(user.id).not.toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual(user.id)
	})

	it('resolves a fresh persisted UUID when listing databases fails', async () => {
		vi.spyOn(indexedDB, 'databases').mockRejectedValue(new DOMException('denied'))

		const user = await session.resolveCurrentUser()

		expect(user.id).toMatch(UUID_PATTERN)
		expect(user.id).not.toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual(user.id)
	})

	it('resolves a fresh persisted UUID when opening the reading database is blocked', async () => {
		vi.spyOn(indexedDB, 'databases').mockResolvedValue([
			{ name: readingSchema.READING_DATABASE_NAME },
		])
		vi.spyOn(indexedDB, 'open').mockImplementation(() => createFakeOpenRequest('blocked'))

		const user = await session.resolveCurrentUser()

		expect(user.id).toMatch(UUID_PATTERN)
		expect(user.id).not.toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual(user.id)
	})

	it('resolves a fresh persisted UUID when opening the reading database errors', async () => {
		vi.spyOn(indexedDB, 'databases').mockResolvedValue([
			{ name: readingSchema.READING_DATABASE_NAME },
		])
		vi.spyOn(indexedDB, 'open').mockImplementation(() => createFakeOpenRequest('error'))

		const user = await session.resolveCurrentUser()

		expect(user.id).toMatch(UUID_PATTERN)
		expect(user.id).not.toEqual('1')
		expect(localStorage.getItem(USER_KEY)).toEqual(user.id)
	})

	it('bootstraps with the session-resolved User and ensures user, language and Reader rows lazily', async () => {
		const readingDb = trackDatabase('session-reading')
		trackedDatabases.add(readingDb)
		const user = await session.resolveCurrentUser()

		const { services } = await bootstrap.bootstrap({
			user,
			readingDatabaseName: readingDb,
			sync: false,
		})
		const reader = await services.reader.ensureReader(spanish)

		expect(reader.id).toEqual(`${user.id}:es`)
		expect(reader.user.id).toEqual(user.id)
		const reopened = await readingSchema.openReadingStoreAtDatabase(readingDb)
		expect(reopened.store.getTable('users')).toEqual({ [user.id]: { id: user.id } })
		expect(reopened.store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
		})
		expect(reopened.store.getTable('readers')).toEqual({
			[`${user.id}:es`]: { id: `${user.id}:es`, user: user.id, language: 'es' },
		})
	})
})
