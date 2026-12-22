import * as domain from '#lib/domain'
import type { DictionaryLoadStatus, IDictionaryRepository } from '#lib/services/ports'
import type { DictionaryStore } from '#lib/adapters/dictionary/schema'
import * as dictionaryRepository from '#lib/adapters/dictionary/dictionaryRepository'

export type DictionaryStoreLoader = (language: domain.Language) => Promise<DictionaryStore>

interface LazyLanguageState {
	status: DictionaryLoadStatus
	repository?: IDictionaryRepository
	error?: unknown
	promise?: Promise<void>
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
		if (existing?.status === 'ready') return Promise.resolve()
		if (existing?.status === 'loading') return existing.promise!
		if (existing?.status === 'error') return Promise.reject(existing.error)

		const state: LazyLanguageState = { status: 'loading' }
		this.states.set(language.code, state)
		let loadResult: Promise<DictionaryStore>
		try {
			loadResult = Promise.resolve(this.loadStore(language))
		} catch (error) {
			loadResult = Promise.reject(error)
		}
		state.promise = loadResult
			.then((store) => {
				const repository = dictionaryRepository.createDictionaryRepository(store)
				if (!repository.get(language)) {
					throw new Error(`Dictionary not found for language: ${language.code}`)
				}
				state.repository = repository
				state.status = 'ready'
				this.notify()
			})
			.catch((error) => {
				state.status = 'error'
				state.error = error
				this.notify()
				throw error
			})
			.finally(() => {
				state.promise = undefined
			})
		this.notify()
		return state.promise
	}

	private notify() {
		for (const listener of [...this.listeners]) listener()
	}
}

export function createLazyDictionaryRepository(loadStore: DictionaryStoreLoader) {
	return new LazyDictionaryRepository(loadStore)
}
