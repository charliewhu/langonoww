import type * as domain from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services/ports'

export function createDictionaryService(dictionaries: IDictionaryRepository) {
	function getDictionary(language: domain.Language) {
		return dictionaries.get(language)
	}

	function ensureLoaded(language: domain.Language) {
		return dictionaries.ensureLoaded(language)
	}

	function getStatus(language: domain.Language) {
		return dictionaries.getStatus(language)
	}

	function subscribe(listener: () => void) {
		return dictionaries.subscribe(listener)
	}

	function lookupDictionaryEntries(language: domain.Language, word: string) {
		const dictionary = getDictionary(language)
		if (!dictionary) return []
		return dictionary.lookup(word)
	}

	return {
		getDictionary,
		lookupDictionaryEntries,
		ensureLoaded,
		getStatus,
		subscribe,

		lookupTranslations(language: domain.Language, word: string) {
			return lookupDictionaryEntries(language, word).flatMap((entry) => entry.translations)
		},
	}
}
