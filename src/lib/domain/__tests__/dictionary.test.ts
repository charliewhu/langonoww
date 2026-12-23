import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'

function translations(partOfSpeech: string, ...texts: string[]) {
	return texts.map((text) => new domain.Translation({ text, partOfSpeech }))
}

function createSpanishDictionary() {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const entries = [
		domain.DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 538280,
			translations: translations('n', 'friend', 'partner'),
			forms: ['amigo', 'amigos'],
		}),
		domain.DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'interj',
			frequency: 538280,
			translations: translations('interj', 'said when realizing something'),
			forms: ['amigo'],
		}),
		domain.DictionaryEntry.create({
			headword: 'venir',
			partOfSpeech: 'v',
			frequency: 820828,
			translations: translations('v', 'to come', 'to arrive'),
			forms: ['viene', 'venir', 'vino'],
		}),
		domain.DictionaryEntry.create({
			headword: 'vino',
			partOfSpeech: 'n',
			frequency: 108882,
			translations: translations('n', 'wine'),
			forms: ['vino', 'vinos'],
		}),
		domain.DictionaryEntry.create({
			headword: 'está',
			partOfSpeech: 'v',
			frequency: 100,
			translations: translations('v', 'is'),
			forms: ['está'],
		}),
	]
	return domain.Dictionary.reconstitute({ language: spanish, entries })
}

function createItalianDictionary() {
	const italian = new domain.Language({ code: 'it', name: 'Italian' })
	const entries = [
		domain.DictionaryEntry.create({
			headword: 'uomo',
			partOfSpeech: 'n',
			frequency: 0,
			translations: translations('n', 'man'),
			forms: ['uomo', 'uomini'],
		}),
		domain.DictionaryEntry.create({
			headword: 'acqua',
			partOfSpeech: 'n',
			frequency: 0,
			translations: translations('n', 'water'),
			forms: ['acqua'],
		}),
		domain.DictionaryEntry.create({
			headword: "l'uomo",
			partOfSpeech: 'n',
			frequency: 0,
			translations: translations('n', 'the man'),
			forms: ["l'uomo"],
		}),
	]
	return domain.Dictionary.reconstitute({ language: italian, entries })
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
		expect(matches[0].translations.map((translation) => translation.text)).toEqual([
			'friend',
			'partner',
		])
		expect(matches[0].partOfSpeech).toEqual('n')
	})

	it('owns validated Translation values built with the entry part of speech', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('amigos')

		expect(matches[0].translations).toHaveLength(2)
		expect(
			matches[0].translations.every((translation) => translation instanceof domain.Translation),
		).toEqual(true)
		expect(matches[0].translations.map((translation) => translation.format())).toEqual([
			'friend (n)',
			'partner (n)',
		])
	})

	it('returns multiple senses and parts of speech for a matched entry', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('amigo')

		expect(matches.map((entry) => entry.partOfSpeech)).toEqual(['interj', 'n'])
		expect(
			matches.flatMap((entry) => entry.translations.map((translation) => translation.text)),
		).toContain('friend')
		expect(
			matches.flatMap((entry) => entry.translations.map((translation) => translation.text)),
		).toContain('said when realizing something')
	})

	it('ranks ambiguous matches such as vino by lemma frequency, most frequent first', () => {
		const dictionary = createSpanishDictionary()
		const matches = dictionary.lookup('vino')

		expect(matches.map((entry) => [entry.headword, entry.partOfSpeech])).toEqual([
			['venir', 'v'],
			['vino', 'n'],
		])
	})

	it('looks up headwords and forms through an index built once rather than rescanning entries', () => {
		const reads = { headword: 0, forms: 0 }
		const original = domain.DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 10,
			translations: translations('n', 'friend'),
			forms: ['amigo', 'amigos'],
		})
		const tracked = new Proxy(original, {
			get(target, property, receiver) {
				if (property === 'headword' || property === 'forms') reads[property] += 1
				return Reflect.get(target, property, receiver)
			},
		})
		const dictionary = domain.Dictionary.reconstitute({
			language: new domain.Language({ code: 'es', name: 'Spanish' }),
			entries: [tracked],
		})

		dictionary.lookup('amigo')
		reads.headword = 0
		reads.forms = 0

		expect(dictionary.lookup('AMIGO')).toEqual([tracked])
		expect(dictionary.lookup('AMIGOS')).toEqual([tracked])
		expect(dictionary.lookup('')).toEqual([])
		expect(dictionary.lookup('desconocido')).toEqual([])
		expect(reads).toEqual({ headword: 0, forms: 0 })
	})

	it('falls back to the suffix after a straight apostrophe when exact lookup misses', () => {
		const dictionary = createItalianDictionary()
		const matches = dictionary.lookup("dell'acqua")

		expect(matches.map((entry) => entry.headword)).toEqual(['acqua'])
		expect(
			matches.flatMap((entry) => entry.translations.map((translation) => translation.text)),
		).toEqual(['water'])
	})

	it('falls back to the suffix after a curly apostrophe when exact lookup misses', () => {
		const dictionary = createItalianDictionary()
		const matches = dictionary.lookup('dell’acqua')

		expect(matches.map((entry) => entry.headword)).toEqual(['acqua'])
		expect(matches[0].translations.map((translation) => translation.text)).toEqual(['water'])
	})

	it('prefers an exact match containing an apostrophe over the apostrophe suffix', () => {
		const dictionary = createItalianDictionary()
		const matches = dictionary.lookup("l'uomo")

		expect(matches.map((entry) => entry.headword)).toEqual(["l'uomo"])
		expect(matches[0].translations.map((translation) => translation.text)).toEqual(['the man'])
	})

	it('returns no entries when neither exact lookup nor apostrophe fallback matches', () => {
		const dictionary = createItalianDictionary()

		expect(dictionary.lookup("l'sconosciuto")).toEqual([])
		expect(dictionary.lookup('sconosciuto')).toEqual([])
		expect(dictionary.lookup("uomo'")).toEqual([])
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
				language: new domain.Language({ code: 'es', name: 'Spanish' }),
				entries: [null as unknown as domain.DictionaryEntry],
			}),
		).toThrow()
		expect(() =>
			domain.Dictionary.reconstitute({
				language: { code: 'es', name: 'Spanish' } as unknown as domain.Language,
				entries: [],
			}),
		).toThrow()
		expect(() =>
			domain.Dictionary.create({
				language: { code: 'es', name: 'Spanish' } as unknown as domain.Language,
				entries: [],
			}),
		).toThrow()
		expect(() =>
			domain.DictionaryEntry.create({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: 1,
				translations: [{ text: 'friend', partOfSpeech: 'n' } as unknown as domain.Translation],
				forms: [],
			}),
		).toThrow()
	})
})
