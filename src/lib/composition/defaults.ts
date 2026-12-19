import type { ReadingDefaults } from '#lib/adapters/readingStore'
import * as languages from '#lib/app/languages'
import * as dictionaryConfig from '#lib/dictionary/config'

export function appReadingDefaults() {
	const defaults: ReadingDefaults = {
		user: languages.DEFAULT_USER,
		languages: languages.supportedLanguages(),
	}
	return defaults
}

export const appDictionarySeedConfigs = languages.supportedLanguages().map((language) => {
	const config = dictionaryConfig.findDictionaryConfig(language.code)
	if (!config) {
		throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
	}
	return config
})
