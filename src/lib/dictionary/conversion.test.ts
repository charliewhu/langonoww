import { describe, expect, it } from 'vitest'
import {
	convertSpanishDictionary,
	serializeSpanishDictionarySeed,
	type SpanishDictionarySource,
} from './conversion'

const source: SpanishDictionarySource = {
	repository: 'https://github.com/doozan/spanish_data',
	commit: 'd23e4048b98f58fa75da92aa44295af418c31cd6',
	attribution: 'Wiktionary data (CC BY-SA) via doozan/spanish_data',
	license: 'CC BY-SA 4.0 / CC BY-SA 3.0',
}

const frequencyCsv = `count,spanish,pos,flags,usage
500,vino,n,,500:vino|20:vinos
450,venir,v,,450:venir|250:vino
400,amigo,n,,400:amigo|100:amigos
200,amigo,interj,,10:amigo
150,hablar,v,,150:hablar|50:hablo
100,falta,n,,100:falta
50,a,none,NOUSAGE,50:a
`

const allFormsCsv = `form,pos,lemma
amigo,n,amigo
amigos,n,amigo
amigo,interj,amigo
vino,n,vino
vino,v,venir
venir,v,venir
vinos,n,vino
hablar,v,hablar
hablo,v,hablar
hablárselo,v,hablar
rareza,n,amigo
"suffix,with,comma",n,amigo
falta,n,falta
faltas,n,falta
`

const esEnData = `_____
vino
pos: n
  meta: {{es-noun|m}}
  gloss: wine (an alcoholic beverage)
  gloss: wine
_____
venir
pos: v
  meta: {{es-verb}}
  gloss: to come
  gloss: to arrive
_____
amigo
pos: n
  meta: {{es-noun|m}}
  gloss: friend
  gloss: partner
pos: interj
  meta: {{head|es|interjection}}
  gloss: said when realizing something
_____
hablar
pos: v
  meta: {{es-verb}}
  gloss: to talk; to speak
  gloss: to speak (a language)
_____
falta
pos: n
  meta: {{es-noun|f}}
  gloss: lack
`

describe('convertSpanishDictionary', () => {
	function convert(overrides: Partial<Parameters<typeof convertSpanishDictionary>[0]> = {}) {
		return convertSpanishDictionary({
			frequencyCsv,
			allFormsCsv,
			esEnData,
			source,
			version: 7,
			lemmaLimit: 4,
			...overrides,
		})
	}

	it('builds a versioned Spanish seed with pinned source attribution', () => {
		const seed = convert()

		expect(seed.version).toEqual(7)
		expect(seed.language).toEqual('es')
		expect(seed.source).toEqual(source)
	})

	it('selects the top lemmas by frequency that have dictionary entries', () => {
		const seed = convert()

		// falta is the fifth known lemma, and a has no dictionary entry.
		expect(seed.entries.map((entry) => entry.headword)).toEqual([
			'amigo',
			'amigo',
			'hablar',
			'venir',
			'vino',
		])
		expect(seed.entries.find((entry) => entry.headword === 'falta')).toBeUndefined()
	})

	it('models entries as headword + part of speech with deduplicated senses', () => {
		const seed = convert()
		const amigoNoun = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n',
		)

		expect(amigoNoun).toEqual({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 400,
			translations: ['friend', 'partner'],
			forms: ['amigo', 'amigos', 'rareza', 'suffix,with,comma'],
		})
		expect(
			seed.entries.find((entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'interj'),
		).toBeDefined()
		expect(seed.entries.filter((entry) => entry.headword === 'vino')[0].translations).toEqual([
			'wine (an alcoholic beverage)',
			'wine',
		])
	})

	it('joins all forms from the forms dataset to selected lemmas and drops forms for unselected lemmas', () => {
		const seed = convert()
		const venir = seed.entries.find((entry) => entry.headword === 'venir')!
		const hablar = seed.entries.find((entry) => entry.headword === 'hablar')!
		const amigoNoun = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'n',
		)!
		const amigoInterj = seed.entries.find(
			(entry) => entry.headword === 'amigo' && entry.partOfSpeech === 'interj',
		)!

		expect(venir.forms).toEqual(['venir', 'vino'])
		expect(hablar.forms).toEqual(['hablar', 'hablo', 'hablárselo'])
		expect(amigoNoun.forms).toEqual(['amigo', 'amigos', 'rareza', 'suffix,with,comma'])
		expect(amigoInterj.forms).toEqual(['amigo'])
		expect(seed.entries.flatMap((entry) => entry.forms)).not.toContain('falta')
		expect(seed.entries.flatMap((entry) => entry.forms)).not.toContain('faltas')
	})

	it('uses the highest frequency for a lemma across its parts of speech', () => {
		const seed = convert()

		expect(
			seed.entries.filter((entry) => entry.headword === 'amigo').map((entry) => entry.frequency),
		).toEqual([400, 400])
	})

	it('sorts entries by headword then part of speech and forms alphabetically', () => {
		const seed = convert()
		const keys = seed.entries.map((entry) => `${entry.headword}\u0000${entry.partOfSpeech}`)

		expect(keys).toEqual([...keys].sort())
		for (const entry of seed.entries) {
			expect(entry.forms).toEqual([...entry.forms].sort())
		}
	})

	it('is deterministic and serializes compact, stable JSON', () => {
		const first = serializeSpanishDictionarySeed(convert())
		const second = serializeSpanishDictionarySeed(convert())

		expect(first).toEqual(second)
		expect(first).not.toContain('\n')
		expect(JSON.parse(first)).toEqual(convert())
	})
})
