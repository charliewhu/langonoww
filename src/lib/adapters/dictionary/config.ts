import type { DictionarySource } from '#lib/adapters/dictionary/conversion'
import * as conversion from '#lib/adapters/dictionary/conversion'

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

async function loadSeedFromUrl(url: string) {
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to load dictionary seed ${url}: ${response.status}`)
	}
	return (await response.json()) as conversion.DictionarySeed
}

export function loadSpanishDictionarySeed() {
	return loadSeedFromUrl('/dictionaries/spanish-en.seed')
}

export function loadItalianDictionarySeed() {
	return loadSeedFromUrl('/dictionaries/italian-en.seed')
}

export const dictionaryConfigs = {
	es: {
		language: conversion.SPANISH_DICTIONARY_LANGUAGE,
		version: conversion.SPANISH_DICTIONARY_SEED_VERSION,
		inputFile: 'Spanish.tsv',
		outputFile: 'static/dictionaries/spanish-en.seed',
		source: wiktionarySource,
		loadSeed: loadSpanishDictionarySeed,
	},
	it: {
		language: conversion.ITALIAN_DICTIONARY_LANGUAGE,
		version: conversion.ITALIAN_DICTIONARY_SEED_VERSION,
		inputFile: 'Italian.tsv',
		outputFile: 'static/dictionaries/italian-en.seed',
		source: wiktionarySource,
		loadSeed: loadItalianDictionarySeed,
	},
} as const satisfies Record<string, DictionaryConfig>

export type SupportedDictionaryLanguage = keyof typeof dictionaryConfigs

export function findDictionaryConfig(languageCode: string) {
	return Object.entries(dictionaryConfigs).find(([code]) => code === languageCode)?.[1]
}
