import { describe, expect, it } from 'vitest'
import {
	ITALIAN_DICTIONARY_LANGUAGE,
	ITALIAN_DICTIONARY_SEED_VERSION,
	SPANISH_DICTIONARY_LANGUAGE,
	SPANISH_DICTIONARY_SEED_VERSION,
} from '#lib/dictionary/conversion'
import {
	allDictionarySeedConfigs,
	dictionarySeedConfigs,
	loadItalianDictionarySeed,
	loadSpanishDictionarySeed,
} from '#lib/dictionary/seed'

describe('dictionary seed configuration', () => {
	it('declares a seed config for every supported Language', () => {
		expect(
			allDictionarySeedConfigs().map((config) => ({
				key: Object.entries(dictionarySeedConfigs).find(([, value]) => value === config)?.[0],
				language: config.language,
				version: config.version,
			})),
		).toEqual([
			{
				key: 'es',
				language: SPANISH_DICTIONARY_LANGUAGE,
				version: SPANISH_DICTIONARY_SEED_VERSION,
			},
			{
				key: 'it',
				language: ITALIAN_DICTIONARY_LANGUAGE,
				version: ITALIAN_DICTIONARY_SEED_VERSION,
			},
		])
	})
})

describe('loadSpanishDictionarySeed', () => {
	it(
		'loads the bundled Spanish Dictionary seed matching the static seed version',
		{ timeout: 30000 },
		async () => {
			const seed = await loadSpanishDictionarySeed()

			expect(seed.language).toEqual(SPANISH_DICTIONARY_LANGUAGE)
			expect(seed.version).toEqual(SPANISH_DICTIONARY_SEED_VERSION)
			expect(seed.entries.length).toBeGreaterThan(0)
		},
	)
})

describe('loadItalianDictionarySeed', () => {
	it(
		'loads the bundled Italian Dictionary seed matching the static seed version',
		{ timeout: 30000 },
		async () => {
			const seed = await loadItalianDictionarySeed()

			expect(seed.language).toEqual(ITALIAN_DICTIONARY_LANGUAGE)
			expect(seed.version).toEqual(ITALIAN_DICTIONARY_SEED_VERSION)
			expect(seed.entries.length).toBeGreaterThan(0)
		},
	)
})
