import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DictionarySeed } from './conversion'

const seed = JSON.parse(
	readFileSync(new URL('../../../static/dictionaries/spanish-en.seed', import.meta.url), 'utf8'),
) as DictionarySeed

describe('Spanish dictionary seed artifact', () => {
	it('declares its language, version, pinned source, attribution and license', () => {
		expect(seed.version).toEqual(3)
		expect(seed.language).toEqual('es')
		expect(seed.source.repository).toEqual('https://github.com/Vuizur/Wiktionary-Dictionaries')
		expect(seed.source.commit).toEqual('be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3')
		expect(seed.source.attribution).toContain('Wiktionary')
		expect(seed.source.attribution).toContain('Vuizur/Wiktionary-Dictionaries')
		expect(seed.source.attribution).toContain('Wiktextract')
		expect(seed.source.attribution).toContain('kaikki')
		expect(seed.source.license).toContain('CC BY-SA')
		expect(seed.source.license).toContain('GFDL')
	})

	it(
		'contains the full unpruned Spanish dictionary with non-empty translations and zero frequency',
		{ timeout: 60_000 },
		() => {
			const headwords = new Set(seed.entries.map((entry) => entry.headword))

			expect(headwords.size).toBeGreaterThan(90000)
			expect(seed.entries.length).toBeGreaterThan(100000)
			expect(seed.entries.length).toBeGreaterThanOrEqual(headwords.size)
			for (const entry of seed.entries) {
				expect(entry.headword.length).toBeGreaterThan(0)
				expect(entry.headword).toEqual(entry.headword.toLowerCase())
				expect(entry.partOfSpeech.length).toBeGreaterThan(0)
				expect(entry.frequency).toEqual(0)
				expect(entry.translations.length).toBeGreaterThan(0)
				expect(entry.translations.every((translation) => translation.length > 0)).toBe(true)
				expect(new Set(entry.translations).size).toEqual(entry.translations.length)
				expect(entry.translations).toEqual([...entry.translations].sort())
				expect(entry.forms).toEqual([...entry.forms].sort())
				expect(new Set(entry.forms).size).toEqual(entry.forms.length)
				expect(entry.forms.every((form) => form.length > 0 && form === form.toLowerCase())).toBe(
					true,
				)
			}
		},
	)

	it('is sorted and has one row per headword and part of speech', () => {
		const keys = seed.entries.map((entry) => `${entry.headword}\u0000${entry.partOfSpeech}`)

		expect(keys).toEqual([...keys].sort())
		expect(new Set(keys).size).toEqual(keys.length)
	})

	it('spot-checks Spanish translations, short part-of-speech labels and inflected forms', () => {
		const find = (headword: string, partOfSpeech?: string) =>
			seed.entries.find(
				(entry) =>
					entry.headword === headword &&
					(partOfSpeech === undefined || entry.partOfSpeech === partOfSpeech),
			)

		expect(find('hola', 'interj')?.translations).toEqual(['hello, hi'])
		expect(find('amigo', 'n')?.translations).toContain('friend')
		expect(find('amigo', 'n')?.forms).toContain('amigos')
		expect(find('venir', 'v')?.forms).toContain('vino')
		expect(find('vino', 'n')?.translations).toContain('wine')
		expect(find('hablar', 'v')?.translations.join(' ')).toContain('to speak')
		expect(find('hablar', 'v')?.forms).toContain('hablás')
		expect(find('españa', 'prop')).toBeDefined()
		expect(seed.entries.some((entry) => entry.partOfSpeech === 'prep_phrase')).toBe(true)
	})
})
