import type * as domain from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services/ports'

export function createDictionaryService(dictionaries: IDictionaryRepository) {
	function getDictionary(language: domain.Language) {
		return dictionaries.get(language)
	}

	function lookupDictionaryEntries(language: domain.Language, word: string) {
		const dictionary = getDictionary(language)
		if (!dictionary) return []
		return dictionary.lookup(word)
	}

	return {
		getDictionary,
		lookupDictionaryEntries,

		lookupTranslations(language: domain.Language, word: string) {
			return lookupDictionaryEntries(language, word).flatMap((entry) => entry.translations)
		},
	}
}
