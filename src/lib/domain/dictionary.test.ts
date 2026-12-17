import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'

function createSpanishDictionary() {
	const spanish = domain.Language.find('es')!
	const entries = [
		domain.DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 538280,
			translations: ['friend', 'partner'],
			forms: ['amigo', 'amigos'],
		}),
		domain.DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'interj',
			frequency: 538280,
			translations: ['said when realizing something'],
			forms: ['amigo'],
		}),
		domain.DictionaryEntry.create({
			headword: 'venir',
			partOfSpeech: 'v',
			frequency: 820828,
			translations: ['to come', 'to arrive'],
			forms: ['viene', 'venir', 'vino'],
		}),
		domain.DictionaryEntry.create({
			headword: 'vino',
			partOfSpeech: 'n',
			frequency: 108882,
			translations: ['wine'],
			forms: ['vino', 'vinos'],
		}),
		domain.DictionaryEntry.create({
			headword: 'está',
			partOfSpeech: 'v',
			frequency: 100,
			translations: ['is'],
			forms: ['está'],
		}),
	]
	return domain.Dictionary.reconstitute({ language: spanish, entries })
}

describe('Dictionary', () => {
	it('is owned by its Language', () => {
		const dictionary = createSpanishDictionary()

		expect(dictionary.language.code).toEqual('es')
		expect(dictionary.language.name).toEqual('Spanish')
		expect(dictionary.entries).toHaveLength(5)
	})

	it('matches headwords exactly after lowercasing the Word', () => {
		const dictionary = createSpanishDictionary()

		expect(dictionary.lookup('Hola')).toEqual([])
		expect(dictionary.lookup('AMIGO').map((entry) => entry.headword)).toEqual(['amigo', 'amigo'])
		expect(dictionary.lookup('esta')).toEqual([])
		expect(dictionary.lookup('está').map((entry) => entry.headword)).toEqual(['está'])
	})

	it('resolves inflected forms such as amigos to their lemma entries', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('amigos')

		expect(matches.map((entry) => entry.headword)).toEqual(['amigo'])
		expect(matches[0].translations).toEqual(['friend', 'partner'])
		expect(matches[0].partOfSpeech).toEqual('n')
	})

	it('returns multiple senses and parts of speech for a matched entry', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('amigo')

		expect(matches.map((entry) => entry.partOfSpeech)).toEqual(['interj', 'n'])
		expect(matches.flatMap((entry) => entry.translations)).toContain('friend')
		expect(matches.flatMap((entry) => entry.translations)).toContain(
			'said when realizing something',
		)
	})

	it('ranks ambiguous matches such as vino by lemma frequency, most frequent first', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('vino')

		expect(matches.map((entry) => [entry.headword, entry.partOfSpeech])).toEqual([
			['venir', 'v'],
			['vino', 'n'],
		])
	})

	it('rejects invalid entries', () => {
		expect(() =>
			domain.DictionaryEntry.reconstitute({
				headword: '',
				partOfSpeech: 'n',
				frequency: 1,
				translations: ['friend'],
				forms: [],
			}),
		).toThrow()
		expect(() =>
			domain.DictionaryEntry.reconstitute({
				headword: 'amigo',
				partOfSpeech: '',
				frequency: 1,
				translations: ['friend'],
				forms: [],
			}),
		).toThrow()
		expect(() =>
			domain.DictionaryEntry.reconstitute({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: -1,
				translations: ['friend'],
				forms: [],
			}),
		).toThrow()
		expect(() =>
			domain.DictionaryEntry.reconstitute({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: 1,
				translations: [],
				forms: [],
			}),
		).toThrow()
		expect(() =>
			domain.Dictionary.reconstitute({
				language: null as unknown as domain.Language,
				entries: [],
			}),
		).toThrow()
		expect(() =>
			domain.Dictionary.reconstitute({
				language: domain.Language.find('es')!,
				entries: [null as unknown as domain.DictionaryEntry],
			}),
		).toThrow()
	})
})
