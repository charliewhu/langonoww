import { describe, expect, it } from 'vitest'
import {
	SPANISH_DICTIONARY_SEED_VERSION,
	convertWiktionaryDictionary,
	serializeDictionarySeed,
	type DictionarySource,
} from '../conversion'

const source: DictionarySource = {
	repository: 'https://github.com/Vuizur/Wiktionary-Dictionaries',
	commit: 'be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3',
	attribution: 'Wiktionary data (CC BY-SA 3.0 / GFDL) via Vuizur/Wiktionary-Dictionaries',
	license: 'CC BY-SA 3.0 / GFDL',
}

const tsv = [
	'Amigo|Amigos|amiga|amigos|amigo\t<i>noun</i><br><ol><li>friend</li><li>(slang) pal</li></ol><br><i>verb</i><br><ol><li>to befriend</li></ol>',
	'amigo\t<i>noun</i><br><ol><li>partner</li><li>friend</li></ol>',
	'  Hablar | hablás | habla | hablás \t<i>verb</i><br><ol><li>  to speak\t</li><li>to talk</li></ol>',
	'Valenzuela\t',
	'vacío\t<i>adj</i><br><ol><li>   </li></ol>',
	'vacío\t<i>noun</i><br><ol><li>empty</li></ol>',
	'z\t<i>character</i><br><ol><li>letter z</li></ol>',
	'a\t<i>preposition</i><br><ol><li>to</li></ol>',
	'perro\t<i>name</i><br><ol><li>Dog (surname)</li></ol>',
	'ay\t<i>intj</i><br><ol><li>ouch</li></ol>',
	'él\t<i>pron</i><br><ol><li>he</li></ol>',
	'con\t<i>prep</i><br><ol><li>with</li></ol>',
	'y\t<i>conj</i><br><ol><li>and</li></ol>',
	'este\t<i>det</i><br><ol><li>this</li></ol>',
	'dos\t<i>num</i><br><ol><li>two</li></ol>',
	'el\t<i>article</i><br><ol><li>the</li></ol>',
	'no\t<i>particle</i><br><ol><li>no</li></ol>',
	'bien\t<i>phrase</i><br><ol><li>well done</li></ol>',
	'abbr\t<i>abbrev</i><br><ol><li>abbreviation</li></ol>',
	'proverbio\t<i>proverb</i><br><ol><li>saying</li></ol>',
	'frase\t<i>prep_phrase</i><br><ol><li>prepositional phrase</li></ol>',
	'símbolo\t<i>symbol</i><br><ol><li>symbol</li></ol>',
	'punto\t<i>punct</i><br><ol><li>period</li></ol>',
].join('\n')

describe('convertWiktionaryDictionary', () => {
	function convert(overrides: Partial<Parameters<typeof convertWiktionaryDictionary>[0]> = {}) {
		return convertWiktionaryDictionary({
			tsv,
			language: 'es',
			version: 7,
			source,
			...overrides,
		})
	}

	it('builds a versioned Language seed with pinned source metadata', () => {
		const seed = convert()

		expect(seed.version).toEqual(7)
		expect(seed.language).toEqual('es')
		expect(seed.source).toEqual(source)
		expect(SPANISH_DICTIONARY_SEED_VERSION).toEqual(3)
	})

	it('parses headword and forms, lowercasing, trimming, deduplicating and sorting forms', () => {
		const seed = convert()
		const amigo = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n',
		)
		const hablar = seed.entries.find(
			(entry) => entry.headword === 'hablar' && entry.partOfSpeech === 'v',
		)

		expect(amigo?.forms).toEqual(['amiga', 'amigo', 'amigos'])
		expect(hablar?.forms).toEqual(['habla', 'hablás'])
	})

	it('parses repeated part-of-speech gloss blocks and strips HTML while normalizing glosses', () => {
		const seed = convert()
		const amigoVerb = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'v',
		)
		const hablar = seed.entries.find(
			(entry) => entry.headword === 'hablar' && entry.partOfSpeech === 'v',
		)

		expect(amigoVerb?.translations).toEqual(['to befriend'])
		expect(hablar?.translations).toEqual(['to speak', 'to talk'])
	})

	it('merges duplicate headword and part-of-speech rows by unioning translations and forms', () => {
		const seed = convert()
		const amigoNoun = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n',
		)

		expect(amigoNoun?.translations).toEqual(['(slang) pal', 'friend', 'partner'])
		expect(amigoNoun?.forms).toEqual(['amiga', 'amigo', 'amigos'])
		expect(
			seed.entries.filter((entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n'),
		).toHaveLength(1)
	})

	it('drops entries with no Translations and ignores empty gloss content', () => {
		const seed = convert()
		const emptyNoun = seed.entries.find(
			(entry) => entry.headword === 'vacío' && entry.partOfSpeech === 'n',
		)

		expect(seed.entries.find((entry) => entry.headword === 'valenzuela')).toBeUndefined()
		expect(seed.entries.find((entry) => entry.headword === 'vacío')).toEqual({
			headword: 'vacío',
			partOfSpeech: 'n',
			frequency: 0,
			translations: ['empty'],
			forms: [],
		})
		expect(emptyNoun?.translations).toEqual(['empty'])
		expect(seed.entries.filter((entry) => entry.headword === 'vacío')).toHaveLength(1)
	})

	it('maps Wiktionary part-of-speech names to short labels and keeps rare labels lowercase', () => {
		const seed = convert()
		const label = (headword: string) =>
			seed.entries.find((entry) => entry.headword === headword)?.partOfSpeech

		expect(seed.entries.find((entry) => entry.partOfSpeech === 'n')?.headword).toBe('amigo')
		expect(seed.entries.find((entry) => entry.partOfSpeech === 'v')?.headword).toBe('amigo')
		expect(seed.entries.find((entry) => entry.headword === 'vacío')?.partOfSpeech).toBe('n')
		expect(seed.entries.find((entry) => entry.headword === 'hablar')?.partOfSpeech).toBe('v')
		expect(
			seed.entries.find((entry) => entry.headword === 'vacío' && entry.partOfSpeech === 'junk'),
		).toBeUndefined()
		expect({
			perro: label('perro'),
			ay: label('ay'),
			él: label('él'),
			con: label('con'),
			y: label('y'),
			este: label('este'),
			dos: label('dos'),
			el: label('el'),
			no: label('no'),
			bien: label('bien'),
			abbr: label('abbr'),
			proverbio: label('proverbio'),
			frase: label('frase'),
			símbolo: label('símbolo'),
			punto: label('punto'),
		}).toEqual({
			perro: 'prop',
			ay: 'interj',
			él: 'pron',
			con: 'prep',
			y: 'conj',
			este: 'det',
			dos: 'num',
			el: 'art',
			no: 'part',
			bien: 'phrase',
			abbr: 'abbrev',
			proverbio: 'proverb',
			frase: 'prep_phrase',
			símbolo: 'symbol',
			punto: 'punct',
		})
	})

	it('sets frequency to zero for every entry', () => {
		const seed = convert()

		expect(seed.entries.length).toBeGreaterThan(0)
		expect(seed.entries.every((entry) => entry.frequency === 0)).toEqual(true)
	})

	it('sorts entries by headword then part of speech, entries translations and forms, and serializes compact deterministic JSON', () => {
		const seed = convert()
		const keys = seed.entries.map((entry) => `${entry.headword}\u0000${entry.partOfSpeech}`)

		expect(keys).toEqual([...keys].sort())
		for (const entry of seed.entries) {
			expect(entry.translations).toEqual([...entry.translations].sort())
			expect(entry.forms).toEqual([...entry.forms].sort())
		}

		const first = serializeDictionarySeed(convert())
		const second = serializeDictionarySeed(convert())
		expect(first).toEqual(second)
		expect(first).not.toContain('\n')
		expect(JSON.parse(first)).toEqual(convert())
	})
})
