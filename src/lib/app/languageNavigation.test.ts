import { describe, expect, it } from 'vitest'
import { languageHref, languageSection } from '#lib/app/languageNavigation'

describe('languageSection', () => {
	it('recognizes the supported Language-scoped routes', () => {
		expect(languageSection('/es/texts', 'es')).toEqual({ name: 'texts' })
		expect(languageSection('/es/texts/add', 'es')).toEqual({ name: 'texts/add' })
		expect(languageSection('/es/words', 'es')).toEqual({ name: 'words' })
		expect(languageSection('/es/texts/text-1', 'es')).toEqual({
			name: 'text-detail',
			id: 'text-1',
		})
		expect(languageSection('/es/texts/text-1/completed', 'es')).toEqual({
			name: 'text-completed',
			id: 'text-1',
		})
	})

	it('decodes Text identifiers and falls back to the Texts list for unknown routes', () => {
		expect(languageSection('/es/texts/a%20b', 'es')).toEqual({
			name: 'text-detail',
			id: 'a b',
		})
		expect(languageSection('/it/texts/text-1', 'es')).toEqual({ name: 'texts' })
		expect(languageSection('/es/unknown', 'es')).toEqual({ name: 'texts' })
		expect(languageSection('/es', 'es')).toEqual({ name: 'texts' })
	})
})

describe('languageHref', () => {
	it('keeps the Add Text, Words and current Text sections when switching Languages', () => {
		expect(
			languageHref({
				pathname: '/es/texts/add',
				currentLanguageCode: 'es',
				targetLanguageCode: 'it',
			}),
		).toEqual('/it/texts/add')
		expect(
			languageHref({
				pathname: '/es/words',
				currentLanguageCode: 'es',
				targetLanguageCode: 'it',
			}),
		).toEqual('/it/words')
		expect(
			languageHref({
				pathname: '/es/texts/text-1',
				currentLanguageCode: 'es',
				targetLanguageCode: 'it',
			}),
		).toEqual('/it/texts')
		expect(
			languageHref({
				pathname: '/es/texts/text-1/completed',
				currentLanguageCode: 'es',
				targetLanguageCode: 'it',
			}),
		).toEqual('/it/texts')
		expect(
			languageHref({
				pathname: '/es/texts',
				currentLanguageCode: 'es',
				targetLanguageCode: 'it',
			}),
		).toEqual('/it/texts')
	})

	it('preserves Text detail routes when selecting the current Language', () => {
		expect(
			languageHref({
				pathname: '/es/texts/text-1',
				currentLanguageCode: 'es',
				targetLanguageCode: 'es',
			}),
		).toEqual('/es/texts/text-1')
		expect(
			languageHref({
				pathname: '/es/texts/text-1/completed',
				currentLanguageCode: 'es',
				targetLanguageCode: 'es',
			}),
		).toEqual('/es/texts/text-1/completed')
		expect(
			languageHref({
				pathname: '/es/texts/add',
				currentLanguageCode: 'es',
				targetLanguageCode: 'es',
			}),
		).toEqual('/es/texts/add')
		expect(
			languageHref({
				pathname: '/es/unknown',
				currentLanguageCode: 'es',
				targetLanguageCode: 'es',
			}),
		).toEqual('/es/texts')
	})
})
