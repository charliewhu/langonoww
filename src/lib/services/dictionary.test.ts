import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { MockUnitOfWork } from './test-utils'

function createDictionary() {
	return domain.Dictionary.create({
		language: domain.Language.find('es')!,
		entries: [
			domain.DictionaryEntry.create({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: 500,
				translations: ['friend', 'partner'],
				forms: ['amigo', 'amigos'],
			}),
			domain.DictionaryEntry.create({
				headword: 'venir',
				partOfSpeech: 'v',
				frequency: 900,
				translations: ['to come'],
				forms: ['venir', 'vino'],
			}),
			domain.DictionaryEntry.create({
				headword: 'vino',
				partOfSpeech: 'n',
				frequency: 100,
				translations: ['wine'],
				forms: ['vino'],
			}),
		],
	})
}

describe('dictionary lookups', () => {
	it('looks up Translations for a Language through its Dictionary', () => {
		const uow = new MockUnitOfWork()
		uow.dictionaries.save(createDictionary())

		const translations = services.lookupTranslations(uow, 'es', 'Amigos')

		expect(translations.map((translation) => translation.format())).toEqual([
			'friend (n)',
			'partner (n)',
		])
	})

	it('ranks ambiguous translations by lemma frequency', () => {
		const uow = new MockUnitOfWork()
		uow.dictionaries.save(createDictionary())

		expect(
			services.lookupTranslations(uow, 'es', 'vino').map((translation) => translation.format()),
		).toEqual(['to come (v)', 'wine (n)'])
	})

	it('returns no Translations for an unknown Word or unsupported Language', () => {
		const uow = new MockUnitOfWork()
		uow.dictionaries.save(createDictionary())

		expect(services.lookupTranslations(uow, 'es', 'desconocido')).toEqual([])
		expect(services.lookupTranslations(uow, 'fr', 'amigo')).toEqual([])
		expect(services.lookupTranslations(new MockUnitOfWork(), 'es', 'amigo')).toEqual([])
	})
})
