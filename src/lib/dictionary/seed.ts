import * as conversion from '#lib/dictionary/conversion'

export async function loadSpanishDictionarySeed() {
	const { default: seed } = await import('#lib/dictionary/spanish-en.seed.json')
	return seed as conversion.DictionarySeed
}

export async function loadItalianDictionarySeed() {
	const { default: seed } = await import('#lib/dictionary/italian-en.seed.json')
	return seed as conversion.DictionarySeed
}

export interface DictionarySeedConfig {
	readonly language: string
	readonly version: number
	readonly loadSeed: () => Promise<conversion.DictionarySeed>
}

export const dictionarySeedConfigs = {
	es: {
		language: conversion.SPANISH_DICTIONARY_LANGUAGE,
		version: conversion.SPANISH_DICTIONARY_SEED_VERSION,
		loadSeed: loadSpanishDictionarySeed,
	},
	it: {
		language: conversion.ITALIAN_DICTIONARY_LANGUAGE,
		version: conversion.ITALIAN_DICTIONARY_SEED_VERSION,
		loadSeed: loadItalianDictionarySeed,
	},
} as const satisfies Record<string, DictionarySeedConfig>

export type DictionaryLanguageCode = keyof typeof dictionarySeedConfigs

export function allDictionarySeedConfigs() {
	return Object.values(dictionarySeedConfigs)
}
