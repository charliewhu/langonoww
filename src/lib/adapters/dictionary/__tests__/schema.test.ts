import { describe, expect, it } from 'vitest'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

describe('dictionary seed validation', () => {
	it('accepts a seed matching the expected Language and manifest seed version', () => {
		expect(() =>
			dictionarySchema.assertDictionarySeedMatches(createSpanishDictionarySeed({ version: 3 }), {
				language: 'es',
				version: 3,
			}),
		).not.toThrow()
	})

	it('rejects a seed whose Language does not match the requested Language', () => {
		expect(() =>
			dictionarySchema.assertDictionarySeedMatches(createSpanishDictionarySeed({ version: 3 }), {
				language: 'it',
				version: 3,
			}),
		).toThrow(/language mismatch/i)
	})

	it('rejects a seed whose version does not match the manifest seed version', () => {
		expect(() =>
			dictionarySchema.assertDictionarySeedMatches(createSpanishDictionarySeed({ version: 2 }), {
				language: 'es',
				version: 3,
			}),
		).toThrow(/version mismatch/i)
	})
})
