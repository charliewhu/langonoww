import { describe, expect, it } from 'vitest'
import {
	SPANISH_DICTIONARY_LANGUAGE,
	SPANISH_DICTIONARY_SEED_VERSION,
} from '#lib/dictionary/conversion'
import {
	dictionaryConfigs,
	findDictionaryConfig,
	loadSpanishDictionarySeed,
} from '#lib/dictionary/config'

describe('dictionary configuration', () => {
	it('declares one config per supported Language with build and seed fields', () => {
		expect(
			Object.entries(dictionaryConfigs).map(([code, config]) => ({
				code,
				language: config.language,
				version: config.version,
				inputFile: config.inputFile,
				outputFile: config.outputFile,
				source: config.source.repository,
				hasLoadSeed: typeof config.loadSeed === 'function',
			})),
		).toEqual([
			{
				code: 'es',
				language: SPANISH_DICTIONARY_LANGUAGE,
				version: SPANISH_DICTIONARY_SEED_VERSION,
				inputFile: 'Spanish.tsv',
				outputFile: 'src/lib/dictionary/spanish-en.seed.json',
				source: 'https://github.com/Vuizur/Wiktionary-Dictionaries',
				hasLoadSeed: true,
			},
		])
		expect(findDictionaryConfig('es')).toBe(dictionaryConfigs.es)
		expect(findDictionaryConfig('fr')).toBeUndefined()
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
