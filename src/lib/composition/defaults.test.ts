import { describe, expect, expectTypeOf, it } from 'vitest'
import type { ReadingDefaults } from '#lib/adapters/readingStore'
import { appReadingDefaults } from '#lib/composition/defaults'

describe('appReadingDefaults', () => {
	it('returns the ReadingDefaults contract', () => {
		expectTypeOf(appReadingDefaults()).toEqualTypeOf<ReadingDefaults>()
		expect(appReadingDefaults().defaultReaderId).toEqual('1:es')
	})
})
