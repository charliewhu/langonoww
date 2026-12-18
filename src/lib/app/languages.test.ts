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
	it('exposes Spanish as the supported Language', () => {
		expect(
			supportedLanguages().map((language) => ({
				code: language.code,
				name: language.name,
			})),
		).toEqual([{ code: 'es', name: 'Spanish' }])
		expect(findLanguage('es')).toBeInstanceOf(Language)
		expect(findLanguage('es')?.name).toEqual('Spanish')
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
		const scope = languageScope('es')

		expect(scope.language).toBe(DEFAULT_LANGUAGE)
		expect(scope.languageCode).toEqual('es')
		expect(scope.readerId).toEqual('1:es')
	})

	it('falls back to the default Language for unknown or missing route codes', () => {
		expect(languageScope('fr').language).toBe(DEFAULT_LANGUAGE)
		expect(languageScope(undefined).language).toBe(DEFAULT_LANGUAGE)
		expect(languageScope('fr').languageCode).toEqual('es')
	})
})
