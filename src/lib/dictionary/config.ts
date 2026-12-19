import type { DictionarySource } from '#lib/dictionary/conversion'
import * as conversion from '#lib/dictionary/conversion'

export const WIKTIONARY_DICTIONARIES_REPOSITORY =
	'https://github.com/Vuizur/Wiktionary-Dictionaries'
export const WIKTIONARY_DICTIONARIES_COMMIT = 'be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3'
export const WIKTIONARY_DICTIONARIES_ATTRIBUTION =
	'Wiktionary data (CC BY-SA 3.0 and GFDL) via Vuizur/Wiktionary-Dictionaries (Wiktextract/kaikki); see upstream README terms'
export const WIKTIONARY_DICTIONARIES_LICENSE =
	'CC BY-SA 3.0 and GFDL (Wiktionary); Vuizur/Wiktionary-Dictionaries has no separate LICENSE file (README terms recorded)'

export interface DictionarySeedConfig {
	readonly language: string
	readonly version: number
	readonly loadSeed: () => Promise<conversion.DictionarySeed>
}

export interface DictionaryConfig extends DictionarySeedConfig {
	readonly inputFile: string
	readonly outputFile: string
	readonly source: DictionarySource
}

const wiktionarySource: DictionarySource = {
	repository: WIKTIONARY_DICTIONARIES_REPOSITORY,
	commit: WIKTIONARY_DICTIONARIES_COMMIT,
	attribution: WIKTIONARY_DICTIONARIES_ATTRIBUTION,
	license: WIKTIONARY_DICTIONARIES_LICENSE,
}

export async function loadSpanishDictionarySeed() {
	const { default: seed } = await import('#lib/dictionary/spanish-en.seed.json')
	return seed as conversion.DictionarySeed
}

export async function loadItalianDictionarySeed() {
	const { default: seed } = await import('#lib/dictionary/italian-en.seed.json')
	return seed as conversion.DictionarySeed
}

export const dictionaryConfigs = {
	es: {
		language: conversion.SPANISH_DICTIONARY_LANGUAGE,
		version: conversion.SPANISH_DICTIONARY_SEED_VERSION,
		inputFile: 'Spanish.tsv',
		outputFile: 'src/lib/dictionary/spanish-en.seed.json',
		source: wiktionarySource,
		loadSeed: loadSpanishDictionarySeed,
	},
	it: {
		language: conversion.ITALIAN_DICTIONARY_LANGUAGE,
		version: conversion.ITALIAN_DICTIONARY_SEED_VERSION,
		inputFile: 'Italian.tsv',
		outputFile: 'src/lib/dictionary/italian-en.seed.json',
		source: wiktionarySource,
		loadSeed: loadItalianDictionarySeed,
	},
} as const satisfies Record<string, DictionaryConfig>

export type SupportedDictionaryLanguage = keyof typeof dictionaryConfigs

export function findDictionaryConfig(languageCode: string) {
	return Object.entries(dictionaryConfigs).find(([code]) => code === languageCode)?.[1]
}
