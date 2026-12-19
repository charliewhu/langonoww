import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import { createDictionaryService } from '#lib/services'
import { MockDictionaryRepository } from '#lib/test-utils/services'

const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
const french = new domain.Language({ code: 'fr', name: 'French' })

function translations(partOfSpeech: string, ...texts: string[]) {
	return texts.map((text) => new domain.Translation({ text, partOfSpeech }))
}

function createDictionary() {
	return domain.Dictionary.create({
		language: spanish,
		entries: [
			domain.DictionaryEntry.create({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: 500,
				translations: translations('n', 'friend', 'partner'),
				forms: ['amigo', 'amigos'],
			}),
			domain.DictionaryEntry.create({
				headword: 'venir',
				partOfSpeech: 'v',
				frequency: 900,
				translations: translations('v', 'to come'),
				forms: ['venir', 'vino'],
			}),
			domain.DictionaryEntry.create({
				headword: 'vino',
				partOfSpeech: 'n',
				frequency: 100,
				translations: translations('n', 'wine'),
				forms: ['vino'],
			}),
		],
	})
}

function setup() {
	const dictionaries = new MockDictionaryRepository()
	dictionaries.save(createDictionary())
	return { dictionaries, service: createDictionaryService(dictionaries) }
}

describe('dictionary lookups', () => {
	it('looks up Translations for a Language through the direct Dictionary port', () => {
		const { service } = setup()

		const translations = service.lookupTranslations(spanish, 'Amigos')

		expect(translations.map((translation) => translation.format())).toEqual([
			'friend (n)',
			'partner (n)',
		])
	})

	it('returns the Dictionary entry Translation values on every lookup without reconstructing them', () => {
		const { dictionaries, service } = setup()
		const dictionary = dictionaries.get(spanish)!
		const entry = dictionary.lookup('amigos')[0]

		const translations = service.lookupTranslations(spanish, 'amigos')

		expect(translations).toEqual(entry.translations)
		expect(
			translations.every((translation, index) => translation === entry.translations[index]),
		).toEqual(true)
	})

	it('ranks ambiguous translations by lemma frequency', () => {
		const { service } = setup()

		expect(
			service.lookupTranslations(spanish, 'vino').map((translation) => translation.format()),
		).toEqual(['to come (v)', 'wine (n)'])
	})

	it('returns no Translations for an unknown Word or a Language without a Dictionary', () => {
		const { service } = setup()

		expect(service.lookupTranslations(spanish, 'desconocido')).toEqual([])
		expect(service.lookupTranslations(french, 'amigo')).toEqual([])
		expect(
			createDictionaryService(new MockDictionaryRepository()).lookupTranslations(spanish, 'amigo'),
		).toEqual([])
	})
})
