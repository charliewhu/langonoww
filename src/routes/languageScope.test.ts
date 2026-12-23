import { describe, expect, it } from 'vitest'
import { Language } from '#lib/domain'
import { DEFAULT_LANGUAGE } from '#lib/catalogue/languages'
import { languageScope } from './languageScope'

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
