import * as domain from '#lib/domain'
import type { DictionaryLoadStatus, IDictionaryRepository } from '#lib/services/ports'
import type { DictionaryStore } from '#lib/adapters/dictionary/schema'
import * as dictionaryRepository from '#lib/adapters/dictionary/dictionaryRepository'

export interface DictionaryStoreLoadResult {
	store: DictionaryStore
	refreshPending?: boolean
}

export type DictionaryStoreLoader = (
	language: domain.Language,
) => Promise<DictionaryStore | DictionaryStoreLoadResult>

interface LazyLanguageState {
	status: DictionaryLoadStatus
	repository?: IDictionaryRepository
	refreshPending?: boolean
	error?: unknown
	promise?: Promise<void>
}

function normalizeLoadResult(result: DictionaryStore | DictionaryStoreLoadResult) {
	if ('store' in result) {
		return { store: result.store, refreshPending: result.refreshPending ?? false }
	}
	return { store: result, refreshPending: false }
}

class LazyDictionaryRepository implements IDictionaryRepository {
	private loadStore: DictionaryStoreLoader
	private states = new Map<string, LazyLanguageState>()
	private listeners = new Set<() => void>()

	constructor(loadStore: DictionaryStoreLoader) {
		this.loadStore = loadStore
	}

	get(language: domain.Language) {
		return this.states.get(language.code)?.repository?.get(language)
	}

	getStatus(language: domain.Language) {
		return this.states.get(language.code)?.status ?? 'idle'
	}

	subscribe(listener: () => void) {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	ensureLoaded(language: domain.Language) {
		const existing = this.states.get(language.code)
		if (existing?.promise) return existing.promise
		if (existing?.status === 'ready' && !existing.refreshPending) return Promise.resolve()

		const hasUsableRepository = existing?.status === 'ready' && existing.repository !== undefined
		const state = existing ?? { status: 'loading' }
		if (!existing) this.states.set(language.code, state)
		state.error = undefined
		if (!hasUsableRepository) state.status = 'loading'
		this.notify()

		let loadResult: Promise<DictionaryStore | DictionaryStoreLoadResult>
		try {
			loadResult = Promise.resolve(this.loadStore(language))
		} catch (error) {
			loadResult = Promise.reject(error)
		}

		const attempt = loadResult
			.then((result) => {
				const normalized = normalizeLoadResult(result)
				const repository = dictionaryRepository.createDictionaryRepository(normalized.store)
				if (!repository.get(language)) {
					throw new Error(`Dictionary not found for language: ${language.code}`)
				}
				state.repository = repository
				state.status = 'ready'
				state.refreshPending = normalized.refreshPending
				state.error = undefined
				this.notify()
			})
			.catch((error) => {
				if (hasUsableRepository && state.repository) {
					state.status = 'ready'
					state.refreshPending = true
					state.error = error
					this.notify()
					return
				}
				state.repository = undefined
				state.status = 'error'
				state.refreshPending = false
				state.error = error
				this.notify()
				throw error
			})
			.finally(() => {
				if (state.promise === attempt) state.promise = undefined
			})
		state.promise = attempt
		return attempt
	}

	private notify() {
		for (const listener of [...this.listeners]) listener()
	}
}

export function createLazyDictionaryRepository(loadStore: DictionaryStoreLoader) {
	return new LazyDictionaryRepository(loadStore)
}
