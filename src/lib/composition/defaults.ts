import type { ReadingDefaults } from '#lib/adapters/readingStore'
import * as languages from '#lib/app/languages'
import * as dictionarySeed from '#lib/dictionary/seed'

export function appReadingDefaults() {
	const defaults: ReadingDefaults = {
		user: languages.DEFAULT_USER,
		defaultLanguage: languages.DEFAULT_LANGUAGE,
		languages: languages.supportedLanguages(),
	}
	return defaults
}

export const appDictionarySeedConfigs = languages.supportedLanguages().map((language) => {
	if (!Object.hasOwn(dictionarySeed.dictionarySeedConfigs, language.code)) {
		throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
	}
	return dictionarySeed.dictionarySeedConfigs[
		language.code as dictionarySeed.DictionaryLanguageCode
	]
})
