import { describe, expect, it, vi } from 'vitest'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/db'
import { LazyDictionaryRepository, TinybaseDictionaryRepository } from './dictionaryRepository'
import * as domain from '#lib/domain'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const seed = createSpanishDictionarySeed()
const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

function createSeededDictionaryStore() {
	const dictionaryStore = createDictionaryStoreWithSchema()
	seedDictionary(dictionaryStore, seed)
	return dictionaryStore
}

describe('TinybaseDictionaryRepository', () => {
	it('reconstitutes the Spanish Language Dictionary from persisted rows', () => {
		const repo = new TinybaseDictionaryRepository(createSeededDictionaryStore())
		const dictionary = repo.get(spanish)

		expect(dictionary?.language.code).toEqual('es')
		expect(dictionary?.entries).toHaveLength(4)
		const hola = dictionary?.entries.find((entry) => entry.headword === 'hola')
		expect(hola?.partOfSpeech).toEqual('interj')
		expect(hola?.forms).toEqual(['hola'])
		expect(hola?.translations.map((translation) => translation.format())).toEqual([
			'hello (interj)',
			'hi (interj)',
		])
		expect(
			hola?.translations.every((translation) => translation instanceof domain.Translation),
		).toEqual(true)
	})

	it('returns undefined when the Language has no seeded Dictionary', () => {
		const repo = new TinybaseDictionaryRepository(createDictionaryStoreWithSchema())

		expect(repo.get(spanish)).toBeUndefined()
	})

	it('refreshes the cached Dictionary when the seed version changes', () => {
		const dictionaryStore = createSeededDictionaryStore()
		const repo = new TinybaseDictionaryRepository(dictionaryStore)
		const before = repo.get(spanish)

		expect(before?.entries).toHaveLength(4)

		seedDictionary(dictionaryStore, {
			...seed,
			version: 2,
			entries: [
				{
					headword: 'amigo',
					partOfSpeech: 'n',
					frequency: 500,
					translations: ['pal'],
					forms: ['amigo', 'amigos'],
				},
			],
		})

		const after = repo.get(spanish)
		expect(after).not.toBe(before)
		expect(after?.entries.map((entry) => entry.headword)).toEqual(['amigo'])
		expect(after?.entries[0].translations.map((translation) => translation.format())).toEqual([
			'pal (n)',
		])
	})

	it('reports a preloaded store as ready and idempotently loaded', async () => {
		const repo = new TinybaseDictionaryRepository(createSeededDictionaryStore())

		expect(repo.getStatus(spanish)).toEqual('ready')
		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(repo.subscribe(() => {})).toBeTypeOf('function')
	})
})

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
		const repo = new LazyDictionaryRepository(loadStore)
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

	it('records load errors and exposes them on subsequent ensureLoaded calls', async () => {
		const failure = new Error('dictionary unavailable')
		const loadStore = vi.fn(async () => {
			throw failure
		})
		const repo = new LazyDictionaryRepository(loadStore)
		const notifications: string[] = []
		repo.subscribe(() => notifications.push(repo.getStatus(spanish)))

		const attempt = repo.ensureLoaded(spanish)
		expect(repo.getStatus(spanish)).toEqual('loading')
		await expect(attempt).rejects.toThrow('dictionary unavailable')

		expect(repo.getStatus(spanish)).toEqual('error')
		expect(repo.get(spanish)).toBeUndefined()
		await expect(repo.ensureLoaded(spanish)).rejects.toThrow('dictionary unavailable')
		expect(loadStore).toHaveBeenCalledTimes(1)
		expect(notifications).toEqual(['loading', 'error'])
	})

	it('fails when the loaded store has no Dictionary for the requested Language', async () => {
		const repo = new LazyDictionaryRepository(async () => createDictionaryStoreWithSchema())

		await expect(repo.ensureLoaded(spanish)).rejects.toThrow(
			'Dictionary not found for language: es',
		)
		expect(repo.getStatus(spanish)).toEqual('error')
	})
})
