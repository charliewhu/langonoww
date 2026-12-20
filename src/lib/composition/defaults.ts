import type { ReadingDefaults } from '#lib/adapters/readingStore'
import * as languages from '#lib/app/languages'
import * as conversion from '#lib/dictionary/conversion'
import * as config from '#lib/dictionary/config'

export function appReadingDefaults() {
	const defaults: ReadingDefaults = {
		user: languages.DEFAULT_USER,
		defaultLanguage: languages.DEFAULT_LANGUAGE,
		languages: languages.supportedLanguages(),
		defaultReaderId: languages.DEFAULT_READER_ID,
	}
	return defaults
}

export const appDictionarySeedConfig = {
	language: languages.DEFAULT_LANGUAGE_CODE,
	seedVersion: conversion.SPANISH_DICTIONARY_SEED_VERSION,
	loadSeed: config.loadSpanishDictionarySeed,
}
