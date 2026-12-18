import type { ReadingDefaults } from '#lib/adapters/readingStore'
import {
	DEFAULT_LANGUAGE,
	DEFAULT_LANGUAGE_CODE,
	DEFAULT_READER_ID,
	DEFAULT_USER,
	supportedLanguages,
} from '#lib/app/languages'
import { SPANISH_DICTIONARY_SEED_VERSION } from '#lib/dictionary/conversion'
import { loadSpanishDictionarySeed } from '#lib/dictionary/seed'

export function appReadingDefaults(): ReadingDefaults {
	return {
		user: DEFAULT_USER,
		defaultLanguage: DEFAULT_LANGUAGE,
		languages: supportedLanguages(),
		defaultReaderId: DEFAULT_READER_ID,
	}
}

export const appDictionarySeedConfig = {
	language: DEFAULT_LANGUAGE_CODE,
	seedVersion: SPANISH_DICTIONARY_SEED_VERSION,
	loadSeed: loadSpanishDictionarySeed,
}
