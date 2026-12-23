import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DictionarySeed } from '../conversion'

function readSeed(name: string) {
	return JSON.parse(
		readFileSync(new URL(`../../../../../static/dictionaries/${name}`, import.meta.url), 'utf8'),
	) as DictionarySeed
}

const seed = readSeed('spanish-en.seed')
const italianSeed = readSeed('italian-en.seed')
function assertValidSeed(seed: DictionarySeed) {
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
		expect(entry.forms.every((form) => form.length > 0 && form === form.toLowerCase())).toBe(true)
	}
}
function assertSortedUniqueKeys(seed: DictionarySeed) {
	const keys = seed.entries.map((entry) => `${entry.headword}\u0000${entry.partOfSpeech}`)
	expect(keys).toEqual([...keys].sort())
	expect(new Set(keys).size).toEqual(keys.length)
}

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

describe('Italian dictionary seed artifact', () => {
	it('declares its language, version, pinned source, attribution and license', () => {
		expect(italianSeed.version).toEqual(1)
		expect(italianSeed.language).toEqual('it')
		expect(italianSeed.source.repository).toEqual(
			'https://github.com/Vuizur/Wiktionary-Dictionaries',
		)
		expect(italianSeed.source.commit).toEqual('be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3')
		expect(italianSeed.source.attribution).toContain('Wiktionary')
		expect(italianSeed.source.attribution).toContain('Vuizur/Wiktionary-Dictionaries')
		expect(italianSeed.source.attribution).toContain('Wiktextract')
		expect(italianSeed.source.attribution).toContain('kaikki')
		expect(italianSeed.source.license).toContain('CC BY-SA')
		expect(italianSeed.source.license).toContain('GFDL')
	})

	it(
		'contains the full unpruned Italian dictionary with valid sorted entries',
		{ timeout: 60_000 },
		() => {
			const headwords = new Set(italianSeed.entries.map((entry) => entry.headword))
			expect(headwords.size).toBeGreaterThan(100000)
			expect(italianSeed.entries.length).toBeGreaterThanOrEqual(headwords.size)
			assertValidSeed(italianSeed)
			assertSortedUniqueKeys(italianSeed)
		},
	)

	it('spot-checks Italian translations, short part-of-speech labels and inflected forms', () => {
		const find = (headword: string, partOfSpeech?: string) =>
			italianSeed.entries.find(
				(entry) =>
					entry.headword === headword &&
					(partOfSpeech === undefined || entry.partOfSpeech === partOfSpeech),
			)

		expect(find('uomo', 'n')?.translations.join(' ')).toContain('man (male human)')
		expect(find('uomo', 'n')?.forms).toContain('uomini')
		expect(find('parlare', 'v')?.translations.join(' ')).toContain('to talk, to speak')
		expect(find('parlare', 'v')?.forms).toEqual(
			expect.arrayContaining(['parla', 'parlano', 'parlava', 'parlerà', 'parlo']),
		)
		expect(find('amico', 'n')?.translations.join(' ')).toContain('friend, companion, partner')
		expect(find('amico', 'n')?.forms).toEqual(expect.arrayContaining(['amica', 'amici', 'amiche']))
		expect(find('acqua', 'n')?.translations).toContain('water')
		expect(find('acqua', 'n')?.forms).toContain('acque')
		expect(find('ciao', 'interj')?.translations.join(' ')).toContain('hello!')
		expect(find('bene', 'adv')?.translations.join(' ')).toContain('well')
		expect(find('il', 'art')?.translations).toContain('the')
		expect(find('di', 'prep')).toBeDefined()
		expect(find('uomo', 'pron')).toBeDefined()
		expect(italianSeed.entries.some((entry) => entry.partOfSpeech === 'prep_phrase')).toBe(true)
	})
})
