import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
				outputFile: 'static/dictionaries/spanish-en.seed',
				source: 'https://github.com/Vuizur/Wiktionary-Dictionaries',
				hasLoadSeed: true,
			},
		])
		expect(findDictionaryConfig('es')).toBe(dictionaryConfigs.es)
		expect(findDictionaryConfig('fr')).toBeUndefined()
	})
})

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('loadSpanishDictionarySeed', () => {
	it(
		'fetches and parses the checked-in Spanish Dictionary seed matching the static seed version',
		{ timeout: 30000 },
		async () => {
			const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
				expect(input).toEqual('/dictionaries/spanish-en.seed')
				return new Response(
					readFileSync(new URL('../../../static/dictionaries/spanish-en.seed', import.meta.url)),
					{ status: 200, headers: { 'content-type': 'application/json' } },
				)
			})
			vi.stubGlobal('fetch', fetchMock)

			const seed = await loadSpanishDictionarySeed()

			expect(fetchMock).toHaveBeenCalledTimes(1)
			expect(seed.language).toEqual(SPANISH_DICTIONARY_LANGUAGE)
			expect(seed.version).toEqual(SPANISH_DICTIONARY_SEED_VERSION)
			expect(seed.entries.length).toBeGreaterThan(0)
		},
	)

	it('fails when the seed asset cannot be fetched', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('missing', { status: 404 })),
		)

		await expect(loadSpanishDictionarySeed()).rejects.toThrow(
			'Failed to load dictionary seed /dictionaries/spanish-en.seed: 404',
		)
	})
})
