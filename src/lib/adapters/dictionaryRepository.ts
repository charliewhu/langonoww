import * as domain from '#lib/domain'
import type { DictionaryLoadStatus, IDictionaryRepository } from '#lib/services/ports'
import type { DictionaryStore } from '#lib/adapters/dictionaryStore'
import * as parseStringArray from '#lib/adapters/parseStringArray'

export class TinybaseDictionaryRepository implements IDictionaryRepository {
	private store: DictionaryStore
	private cache = new Map<string, { version: number; dictionary: domain.Dictionary }>()

	constructor(store: DictionaryStore) {
		this.store = store
		this.store.addTableListener('dictionaries', () => {
			this.cache.clear()
		})
		this.store.addTableListener('dictionary_entries', () => {
			this.cache.clear()
		})
	}

	get(language: domain.Language) {
		const row = this.store.getRow('dictionaries', language.code)
		const version = row?.version
		if (typeof version !== 'number') return undefined

		const cached = this.cache.get(language.code)
		if (cached && cached.version === version) return cached.dictionary

		const entries = Object.entries(this.store.getTable('dictionary_entries'))
			.filter(([, entryRow]) => entryRow.dictionary === language.code)
			.map(([, entryRow]) => {
				const translations = parseStringArray.parseStringArray(entryRow.translations)
				if (!translations) throw new Error('Invalid dictionary translations')
				const forms = parseStringArray.parseStringArray(entryRow.forms)
				if (!forms) throw new Error('Invalid dictionary forms')

				return domain.DictionaryEntry.reconstitute({
					headword: entryRow.headword ?? '',
					partOfSpeech: entryRow.partOfSpeech ?? '',
					frequency: entryRow.frequency ?? 0,
					translations,
					forms,
				})
			})

		const dictionary = domain.Dictionary.reconstitute({ language, entries })
		this.cache.set(language.code, { version, dictionary })
		return dictionary
	}

	ensureLoaded(language: domain.Language) {
		void language
		return Promise.resolve()
	}

	getStatus(language: domain.Language) {
		void language
		return 'ready' as const
	}

	subscribe(listener: () => void) {
		void listener
		return () => {}
	}
}

export type DictionaryStoreLoader = (language: domain.Language) => Promise<DictionaryStore>

interface LazyLanguageState {
	status: DictionaryLoadStatus
	repository?: TinybaseDictionaryRepository
	error?: unknown
	promise?: Promise<void>
}

export class LazyDictionaryRepository implements IDictionaryRepository {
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
				const repository = new TinybaseDictionaryRepository(store)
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
