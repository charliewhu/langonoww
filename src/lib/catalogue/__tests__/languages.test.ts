import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Language } from '#lib/domain'
import * as catalogue from '#lib/catalogue/languages'

describe('Language catalogue manifest', () => {
	it('declares the default Language and each Language entry with code, name and seed version', () => {
		const manifest = JSON.parse(
			readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'),
		) as {
			defaultLanguage: string
			languages: { code: string; name: string; seedVersion: number }[]
		}

		expect(manifest.defaultLanguage).toEqual('es')
		expect(manifest.languages).toEqual([
			{ code: 'es', name: 'Spanish', seedVersion: 3 },
			{ code: 'it', name: 'Italian', seedVersion: 1 },
		])
	})

	it('exposes supported Languages, default Language and lookup by code from the manifest', () => {
		expect(
			catalogue.supportedLanguages().map((language) => ({
				code: language.code,
				name: language.name,
			})),
		).toEqual([
			{ code: 'es', name: 'Spanish' },
			{ code: 'it', name: 'Italian' },
		])
		expect(catalogue.findLanguage('es')).toBeInstanceOf(Language)
		expect(catalogue.findLanguage('es')?.name).toEqual('Spanish')
		expect(catalogue.findLanguage('it')).toBeInstanceOf(Language)
		expect(catalogue.findLanguage('it')?.name).toEqual('Italian')
		expect(catalogue.findLanguage('fr')).toBeUndefined()
		expect(catalogue.findLanguage(undefined)).toBeUndefined()

		expect(catalogue.DEFAULT_LANGUAGE.code).toEqual('es')
		expect(catalogue.DEFAULT_LANGUAGE_CODE).toEqual('es')
		expect(catalogue.findLanguageEntry('es')).toEqual({
			code: 'es',
			name: 'Spanish',
			seedVersion: 3,
		})
		expect(catalogue.supportedLanguageEntries()).toEqual([
			{ code: 'es', name: 'Spanish', seedVersion: 3 },
			{ code: 'it', name: 'Italian', seedVersion: 1 },
		])
	})

	it('rejects duplicate Language codes', () => {
		expect(() =>
			catalogue.validateLanguageManifest({
				defaultLanguage: 'es',
				languages: [
					{ code: 'es', name: 'Spanish', seedVersion: 3 },
					{ code: 'es', name: 'Castilian', seedVersion: 4 },
				],
			}),
		).toThrow(/duplicate/i)
	})

	it('rejects a missing default Language', () => {
		expect(() =>
			catalogue.validateLanguageManifest({
				defaultLanguage: 'fr',
				languages: [{ code: 'es', name: 'Spanish', seedVersion: 3 }],
			}),
		).toThrow(/default/i)
	})

	it('rejects malformed manifest entries', () => {
		expect(() => catalogue.validateLanguageManifest(null)).toThrow()
		expect(() =>
			catalogue.validateLanguageManifest({ defaultLanguage: 'es', languages: [] }),
		).toThrow()
		expect(() =>
			catalogue.validateLanguageManifest({
				defaultLanguage: 'es',
				languages: [{ code: 'es', name: '', seedVersion: 3 }],
			}),
		).toThrow()
		expect(() =>
			catalogue.validateLanguageManifest({
				defaultLanguage: 'es',
				languages: [{ code: 'es', name: 'Spanish', seedVersion: 0 }],
			}),
		).toThrow()
	})
})
