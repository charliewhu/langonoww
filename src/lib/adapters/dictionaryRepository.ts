import type { Store } from 'tinybase/with-schemas'
import * as domain from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services'
import type { TinybaseSchema } from './tinybase'

function parseStringArray(raw: unknown, field: string) {
	if (typeof raw !== 'string' || raw.length === 0) throw new Error(`Invalid ${field}`)
	const parsed: unknown = JSON.parse(raw)
	if (!Array.isArray(parsed) || !parsed.every((value) => typeof value === 'string')) {
		throw new Error(`Invalid ${field}`)
	}
	return parsed
}

export class TinybaseDictionaryRepository implements IDictionaryRepository {
	private db: Store<TinybaseSchema>
	private cache = new Map<string, { version: number; dictionary: domain.Dictionary }>()

	constructor(db: Store<TinybaseSchema>) {
		this.db = db
		this.db.addTablesListener(() => {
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
			.map(([, entryRow]) =>
				domain.DictionaryEntry.reconstitute({
					headword: entryRow.headword ?? '',
					partOfSpeech: entryRow.partOfSpeech ?? '',
					frequency: entryRow.frequency ?? 0,
					translations: parseStringArray(entryRow.translations, 'dictionary translations'),
					forms: parseStringArray(entryRow.forms, 'dictionary forms'),
				}),
			)

		const dictionary = domain.Dictionary.reconstitute({ language, entries })
		this.cache.set(language.code, { version, dictionary })
		return dictionary
	}
}
