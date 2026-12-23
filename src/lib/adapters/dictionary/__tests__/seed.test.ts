import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as catalogue from '#lib/catalogue/languages'
import * as seed from '#lib/adapters/dictionary/seed'

function stubSeedFetch(languageCode: string, version?: number) {
	const url =
		version === undefined
			? `/dictionaries/${languageCode}.seed`
			: `/dictionaries/${languageCode}.seed?v=${version}`
	const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
		expect(input).toEqual(url)
		return new Response(
			readFileSync(
				new URL(`../../../../../static/dictionaries/${languageCode}.seed`, import.meta.url),
			),
			{
				status: 200,
				headers: { 'content-type': 'application/json' },
			},
		)
	})
	vi.stubGlobal('fetch', fetchMock)
	return fetchMock
}

afterEach(() => {
	vi.unstubAllGlobals()
})

describe('dictionary seed convention', () => {
	it('addresses each seed under static dictionaries by Language code', () => {
		expect(seed.dictionarySeedPath('es')).toEqual('/dictionaries/es.seed')
		expect(seed.dictionarySeedPath('it')).toEqual('/dictionaries/it.seed')
		expect(seed.dictionarySeedPath('es', 3)).toEqual('/dictionaries/es.seed?v=3')
	})

	it(
		'fetches and parses each manifest Language seed matching its manifest seed version',
		{ timeout: 30000 },
		async () => {
			for (const entry of catalogue.supportedLanguageEntries()) {
				const fetchMock = stubSeedFetch(entry.code, entry.seedVersion)

				const loaded = await seed.loadDictionarySeed(entry.code, entry.seedVersion)

				expect(fetchMock).toHaveBeenCalledTimes(1)
				expect(loaded.language).toEqual(entry.code)
				expect(loaded.version).toEqual(entry.seedVersion)
				expect(loaded.entries.length).toBeGreaterThan(0)
				vi.unstubAllGlobals()
			}
		},
	)

	it('fails when the seed asset cannot be fetched', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('missing', { status: 404 })),
		)

		await expect(seed.loadDictionarySeed('es')).rejects.toThrow(
			'Failed to load dictionary seed /dictionaries/es.seed: 404',
		)
	})
})
