import { describe, expect, expectTypeOf, it } from 'vitest'
import type { ReadingDefaults } from '#lib/adapters/readingStore'
import { appDictionarySeedConfigs, appReadingDefaults } from '#lib/composition/defaults'

describe('appReadingDefaults', () => {
	it('returns the ReadingDefaults contract for every supported Language', () => {
		const defaults = appReadingDefaults()
		expectTypeOf(defaults).toEqualTypeOf<ReadingDefaults>()
		expect(defaults.defaultLanguage.code).toEqual('es')
		expect(
			defaults.languages.map((language) => ({ code: language.code, name: language.name })),
		).toEqual([
			{ code: 'es', name: 'Spanish' },
			{ code: 'it', name: 'Italian' },
		])
	})
})

describe('appDictionarySeedConfigs', () => {
	it('declares the Spanish and Italian dictionary seed configs', () => {
		expect(
			appDictionarySeedConfigs.map((config) => ({
				language: config.language,
				version: config.version,
			})),
		).toEqual([
			{ language: 'es', version: 3 },
			{ language: 'it', version: 1 },
		])
		expect(appDictionarySeedConfigs.every((config) => typeof config.loadSeed === 'function')).toBe(
			true,
		)
	})
})
