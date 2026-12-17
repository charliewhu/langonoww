import { describe, expect, it } from 'vitest'
import seedJson from './spanish-en.seed.json'
import type { SpanishDictionarySeed } from './conversion'

const seed = seedJson as SpanishDictionarySeed

describe('Spanish dictionary seed artifact', () => {
	it('declares its language, version, pinned source, attribution and license', () => {
		expect(seed.version).toEqual(1)
		expect(seed.language).toEqual('es')
		expect(seed.source.repository).toEqual('https://github.com/doozan/spanish_data')
		expect(seed.source.commit).toMatch(/^[0-9a-f]{40}$/)
		expect(seed.source.attribution).toContain('Wiktionary')
		expect(seed.source.attribution).toContain('doozan/spanish_data')
		expect(seed.source.license).toContain('CC BY-SA')
	})

	it('contains roughly the top 10,000 lemmas with non-empty translations and forms', () => {
		const lemmas = new Set(seed.entries.map((entry) => entry.headword))

		expect(lemmas.size).toBeGreaterThanOrEqual(9900)
		expect(lemmas.size).toBeLessThanOrEqual(10100)
		expect(seed.entries.length).toBeGreaterThanOrEqual(lemmas.size)
		for (const entry of seed.entries) {
			expect(entry.headword.length).toBeGreaterThan(0)
			expect(entry.partOfSpeech.length).toBeGreaterThan(0)
			expect(entry.frequency).toBeGreaterThan(0)
			expect(entry.translations.length).toBeGreaterThan(0)
			expect(entry.translations.every((translation) => translation.length > 0)).toBeTruthy()
			expect(entry.forms).toEqual([...entry.forms].sort())
		}
	})

	it('is sorted and has one row per headword and part of speech', () => {
		const keys = seed.entries.map((entry) => `${entry.headword}\u0000${entry.partOfSpeech}`)

		expect(keys).toEqual([...keys].sort())
		expect(new Set(keys).size).toEqual(keys.length)
	})

	it('includes inflected forms that resolve to their lemmas', () => {
		const amigo = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n',
		)
		const venir = seed.entries.find(
			(entry) => entry.headword === 'venir' && entry.partOfSpeech === 'v',
		)
		const vino = seed.entries.find(
			(entry) => entry.headword === 'vino' && entry.partOfSpeech === 'n',
		)

		expect(amigo?.forms).toContain('amigos')
		expect(venir?.forms).toContain('vino')
		expect(vino).toBeDefined()
		expect(venir!.frequency).toBeGreaterThan(vino!.frequency)
		expect(amigo?.translations).toContain('friend')
	})
})
