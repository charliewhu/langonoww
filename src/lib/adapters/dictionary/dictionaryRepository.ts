import * as domain from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services/ports'
import type { DictionaryStore } from '#lib/adapters/dictionary/schema'
import * as parseStringArray from '#lib/adapters/store/parseStringArray'

class TinybaseDictionaryRepository implements IDictionaryRepository {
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
export function createDictionaryRepository(store: DictionaryStore) {
	return new TinybaseDictionaryRepository(store)
}
