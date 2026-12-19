import { describe, expect, it } from 'vitest'
import { Language } from '#lib/domain'
import {
	DEFAULT_LANGUAGE,
	DEFAULT_LANGUAGE_CODE,
	DEFAULT_READER_ID,
	DEFAULT_USER,
	findLanguage,
	supportedLanguages,
} from './languages'
import { languageScope } from './languageScope'

describe('app supported Languages', () => {
	it('exposes Spanish and Italian as the supported Languages', () => {
		expect(
			supportedLanguages().map((language) => ({
				code: language.code,
				name: language.name,
			})),
		).toEqual([
			{ code: 'es', name: 'Spanish' },
			{ code: 'it', name: 'Italian' },
		])
		expect(findLanguage('es')).toBeInstanceOf(Language)
		expect(findLanguage('es')?.name).toEqual('Spanish')
		expect(findLanguage('it')).toBeInstanceOf(Language)
		expect(findLanguage('it')?.name).toEqual('Italian')
		expect(findLanguage('fr')).toBeUndefined()
	})

	it('owns the default User, Language and Reader values', () => {
		expect(DEFAULT_USER.id).toEqual('1')
		expect(DEFAULT_LANGUAGE.code).toEqual('es')
		expect(DEFAULT_LANGUAGE_CODE).toEqual('es')
		expect(DEFAULT_READER_ID).toEqual('1:es')
	})
})

describe('languageScope', () => {
	it('supplies the concrete supported Language for the requested route code', () => {
		const spanish = languageScope('es')
		expect(spanish.language).toBe(DEFAULT_LANGUAGE)
		expect(spanish.languageCode).toEqual('es')
		expect(spanish.readerId).toEqual('1:es')

		const italian = languageScope('it')
		expect(italian.language).toEqual(expect.objectContaining({ code: 'it', name: 'Italian' }))
		expect(italian.language).toBeInstanceOf(Language)
		expect(italian.languageCode).toEqual('it')
		expect(italian.readerId).toEqual('1:it')
	})

	it('falls back to the default Language for unknown or missing route codes', () => {
		expect(languageScope('fr').language).toBe(DEFAULT_LANGUAGE)
		expect(languageScope(undefined).language).toBe(DEFAULT_LANGUAGE)
		expect(languageScope('fr').languageCode).toEqual('es')
	})
})
