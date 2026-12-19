import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
const french = new domain.Language({ code: 'fr', name: 'French' })

describe('dictionary lookups', () => {
	it('looks up Translations for a Language through the direct Dictionary port', () => {
		const { services } = createTestServices()

		const translations = services.dictionary.lookupTranslations(spanish, 'Hola')

		expect(translations.map((translation) => translation.format())).toEqual([
			'hello (interj)',
			'hi (interj)',
		])
	})

	it('resolves word forms to their Dictionary entry', () => {
		const { services } = createTestServices()

		expect(
			services.dictionary.lookupTranslations(spanish, 'amigos').map((t) => t.format()),
		).toEqual(['friend (n)'])
	})

	it('returns the Dictionary entry Translation values on every lookup without reconstructing them', () => {
		const { services } = createTestServices()
		const dictionary = services.dictionary.getDictionary(spanish)!
		const entry = dictionary.lookup('amigos')[0]

		const translations = services.dictionary.lookupTranslations(spanish, 'amigos')

		expect(translations).toEqual(entry.translations)
		expect(
			translations.every((translation, index) => translation === entry.translations[index]),
		).toEqual(true)
	})

	it('ranks ambiguous translations by lemma frequency', () => {
		const { services } = createTestServices()

		expect(services.dictionary.lookupTranslations(spanish, 'vino').map((t) => t.format())).toEqual([
			'to come (v)',
			'wine (n)',
		])
	})

	it('returns no Translations for an unknown Word or a Language without a Dictionary', () => {
		const { services } = createTestServices()

		expect(services.dictionary.lookupTranslations(spanish, 'desconocido')).toEqual([])
		expect(services.dictionary.lookupTranslations(french, 'amigo')).toEqual([])
		expect(services.dictionary.getDictionary(french)).toBeUndefined()
		expect(services.dictionary.lookupDictionaryEntries(french, 'amigo')).toEqual([])
	})

	it('returns undefined and no entries when no Dictionary has been seeded', () => {
		const { services } = createTestServices({ dictionarySeed: null })

		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()
		expect(services.dictionary.lookupTranslations(spanish, 'amigo')).toEqual([])
	})

	it('constructs a Dictionary service around an injected Dictionary port', () => {
		const { uow, dictionaries } = createTestServices()
		const service = services.createDictionaryService(dictionaries)

		expect(service.getDictionary(spanish)?.language.code).toEqual('es')
		expect('dictionaries' in uow).toEqual(false)
	})
})
