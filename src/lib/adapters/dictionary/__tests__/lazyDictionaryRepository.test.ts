import { describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import { createLazyDictionaryRepository } from '../lazyDictionaryRepository'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const seed = createSpanishDictionarySeed()
const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

function createSeededDictionaryStore() {
	const dictionaryStore = createDictionaryStoreWithSchema()
	seedDictionary(dictionaryStore, seed)
	return dictionaryStore
}

function deferred<T>() {
	let resolve!: (value: T) => void
	let reject!: (error: unknown) => void
	const promise = new Promise<T>((resolvePromise, rejectPromise) => {
		resolve = resolvePromise
		reject = rejectPromise
	})
	return { promise, resolve, reject }
}

describe('LazyDictionaryRepository', () => {
	it('loads only the requested Language on demand and notifies status transitions', async () => {
		const italian = new domain.Language({ code: 'it', name: 'Italian' })
		const gate = deferred<ReturnType<typeof createDictionaryStoreWithSchema>>()
		const loadStore = vi.fn(() => gate.promise)
		const repo = createLazyDictionaryRepository(loadStore)
		const notifications: string[] = []
		const unsubscribe = repo.subscribe(() => notifications.push(repo.getStatus(spanish)))

		expect(repo.getStatus(spanish)).toEqual('idle')
		expect(repo.get(spanish)).toBeUndefined()
		expect(loadStore).not.toHaveBeenCalled()

		const first = repo.ensureLoaded(spanish)
		const second = repo.ensureLoaded(spanish)

		expect(second).toBe(first)
		expect(loadStore).toHaveBeenCalledTimes(1)
		expect(loadStore).toHaveBeenCalledWith(spanish)
		expect(repo.getStatus(spanish)).toEqual('loading')
		expect(repo.get(spanish)).toBeUndefined()
		expect(repo.getStatus(italian)).toEqual('idle')
		expect(loadStore).not.toHaveBeenCalledWith(italian)

		gate.resolve(createSeededDictionaryStore())
		await first

		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)
		expect(repo.getStatus(italian)).toEqual('idle')
		expect(notifications).toEqual(['loading', 'ready'])
		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(loadStore).toHaveBeenCalledTimes(1)
		unsubscribe()
	})

	it('retries failed loads, deduplicates concurrent retries and notifies recovery', async () => {
		const failure = new Error('dictionary unavailable')
		const retryGate = deferred<ReturnType<typeof createDictionaryStoreWithSchema>>()
		const loadStore = vi
			.fn()
			.mockRejectedValueOnce(failure)
			.mockImplementationOnce(() => retryGate.promise)
		const repo = createLazyDictionaryRepository(loadStore)
		const notifications: string[] = []
		repo.subscribe(() => notifications.push(repo.getStatus(spanish)))

		await expect(repo.ensureLoaded(spanish)).rejects.toThrow('dictionary unavailable')
		expect(repo.getStatus(spanish)).toEqual('error')
		expect(repo.get(spanish)).toBeUndefined()

		const firstRetry = repo.ensureLoaded(spanish)
		const secondRetry = repo.ensureLoaded(spanish)
		expect(secondRetry).toBe(firstRetry)
		expect(loadStore).toHaveBeenCalledTimes(2)
		expect(repo.getStatus(spanish)).toEqual('loading')

		retryGate.resolve(createSeededDictionaryStore())
		await firstRetry

		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)
		expect(notifications).toEqual(['loading', 'error', 'loading', 'ready'])
	})

	it('keeps a usable dictionary while a stale seed refresh is pending and retries later', async () => {
		const staleStore = createSeededDictionaryStore()
		const freshStore = createDictionaryStoreWithSchema()
		seedDictionary(freshStore, createSpanishDictionarySeed({ version: 2 }))
		const retryGate = deferred<{
			store: ReturnType<typeof createDictionaryStoreWithSchema>
			refreshPending?: boolean
		}>()
		const loadStore = vi
			.fn()
			.mockResolvedValueOnce({ store: staleStore, refreshPending: true })
			.mockImplementationOnce(() => retryGate.promise)
		const repo = createLazyDictionaryRepository(loadStore)
		const notifications: string[] = []
		repo.subscribe(() => notifications.push(repo.getStatus(spanish)))

		await repo.ensureLoaded(spanish)
		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)

		const firstRefresh = repo.ensureLoaded(spanish)
		const secondRefresh = repo.ensureLoaded(spanish)
		expect(secondRefresh).toBe(firstRefresh)
		expect(loadStore).toHaveBeenCalledTimes(2)
		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)

		retryGate.resolve({ store: freshStore, refreshPending: false })
		await firstRefresh

		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)
		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(loadStore).toHaveBeenCalledTimes(2)
		expect(notifications.filter((status) => status === 'ready')).toHaveLength(3)
	})

	it('keeps the usable dictionary when a pending refresh throws and retries again later', async () => {
		const staleStore = createSeededDictionaryStore()
		const loadStore = vi
			.fn()
			.mockResolvedValueOnce({ store: staleStore, refreshPending: true })
			.mockRejectedValueOnce(new Error('still offline'))
			.mockResolvedValueOnce({
				store: createSeededDictionaryStore(),
				refreshPending: false,
			})
		const repo = createLazyDictionaryRepository(loadStore)

		await repo.ensureLoaded(spanish)
		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)

		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(loadStore).toHaveBeenCalledTimes(3)
		expect(repo.getStatus(spanish)).toEqual('ready')
		expect(repo.get(spanish)?.entries).toHaveLength(4)
	})

	it('fails when the loaded store has no Dictionary for the requested Language', async () => {
		const repo = createLazyDictionaryRepository(async () => createDictionaryStoreWithSchema())

		await expect(repo.ensureLoaded(spanish)).rejects.toThrow(
			'Dictionary not found for language: es',
		)
		expect(repo.getStatus(spanish)).toEqual('error')
	})
})
