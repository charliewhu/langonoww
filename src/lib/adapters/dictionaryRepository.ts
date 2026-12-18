import type { Store } from 'tinybase/with-schemas'
import * as domain from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services'
import type { TinybaseSchema } from './tinybase'
import { parseStringArray } from './parseStringArray'

export class TinybaseDictionaryRepository implements IDictionaryRepository {
	private db: Store<TinybaseSchema>
	private cache = new Map<string, { version: number; dictionary: domain.Dictionary }>()

	constructor(db: Store<TinybaseSchema>) {
		this.db = db
		this.db.addTableListener('dictionaries', () => {
			this.cache.clear()
		})
		this.db.addTableListener('dictionary_entries', () => {
			this.cache.clear()
		})
	}

	get(language: domain.Language) {
		const row = this.db.getRow('dictionaries', language.code)
		const version = row.version
		if (typeof version !== 'number') return undefined

		const cached = this.cache.get(language.code)
		if (cached && cached.version === version) return cached.dictionary

		const entries = Object.entries(this.db.getTable('dictionary_entries'))
			.filter(([, entryRow]) => entryRow.dictionary === language.code)
			.map(([, entryRow]) => {
				const translations = parseStringArray(entryRow.translations)
				if (!translations) throw new Error('Invalid dictionary translations')
				const forms = parseStringArray(entryRow.forms)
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
}
