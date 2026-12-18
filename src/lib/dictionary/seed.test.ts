import { describe, expect, it } from 'vitest'
import {
	SPANISH_DICTIONARY_LANGUAGE,
	SPANISH_DICTIONARY_SEED_VERSION,
} from '#lib/dictionary/conversion'
import { loadSpanishDictionarySeed } from '#lib/dictionary/seed'

describe('loadSpanishDictionarySeed', () => {
	it('loads the bundled Spanish Dictionary seed matching the static seed version', async () => {
		const seed = await loadSpanishDictionarySeed()

		expect(seed.language).toEqual(SPANISH_DICTIONARY_LANGUAGE)
		expect(seed.version).toEqual(SPANISH_DICTIONARY_SEED_VERSION)
		expect(seed.entries.length).toBeGreaterThan(0)
	})
})
