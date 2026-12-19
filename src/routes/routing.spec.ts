import { beforeEach, describe, expect, it } from 'vitest'
import { isHttpError, isRedirect } from '@sveltejs/kit'
import { LANGUAGE_PREFERENCE_KEY } from '#lib/app/languagePreference'
import { load as rootLoad } from './+page'
import { load as legacyTextsLoad } from './texts/+page'
import { load as legacyAddTextLoad } from './texts/add/+page'
import { load as legacyTextLoad } from './texts/[id]/+page'
import { load as legacyCompletedLoad } from './texts/[id]/completed/+page'
import { load as legacyWordsLoad } from './words/+page'
import { load as languageLayoutLoad } from './[lang]/+layout'

function redirectedTo(work: () => unknown) {
	try {
		work()
	} catch (error) {
		if (isRedirect(error)) return error.location
		throw error
	}
	throw new Error('Expected redirect')
}

function loadResult(work: () => unknown) {
	try {
		return { result: work() }
	} catch (error) {
		return { error }
	}
}

function expectLegacyRoutesRedirectTo(languageCode: string) {
	expect(redirectedTo(() => rootLoad())).toBe(`/${languageCode}/texts`)
	expect(redirectedTo(() => legacyTextsLoad())).toBe(`/${languageCode}/texts`)
	expect(redirectedTo(() => legacyAddTextLoad())).toBe(`/${languageCode}/texts/add`)
	expect(redirectedTo(() => legacyTextLoad({ params: { id: 'text-1' } } as never))).toBe(
		`/${languageCode}/texts/text-1`,
	)
	expect(redirectedTo(() => legacyCompletedLoad({ params: { id: 'text-1' } } as never))).toBe(
		`/${languageCode}/texts/text-1/completed`,
	)
	expect(redirectedTo(() => legacyWordsLoad())).toBe(`/${languageCode}/words`)
}

describe('language routing', () => {
	beforeEach(() => {
		localStorage.clear()
	})

	it('redirects / and legacy routes to the Spanish texts section by default', () => {
		expectLegacyRoutesRedirectTo('es')
	})

	it('redirects / and legacy routes to the remembered supported Language', () => {
		localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'it')

		expectLegacyRoutesRedirectTo('it')
	})

	it('ignores unsupported remembered Language codes and defaults to Spanish', () => {
		localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'fr')

		expectLegacyRoutesRedirectTo('es')
	})

	it('persists the Language when a supported Language route loads and restores it afterward', () => {
		const italian = loadResult(() => languageLayoutLoad({ params: { lang: 'it' } } as never))
		expect(italian.result).toEqual({ language: { code: 'it', name: 'Italian' } })
		expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('it')
		expect(redirectedTo(() => rootLoad())).toBe('/it/texts')

		const spanish = loadResult(() => languageLayoutLoad({ params: { lang: 'es' } } as never))
		expect(spanish.result).toEqual({ language: { code: 'es', name: 'Spanish' } })
		expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('es')
		expect(redirectedTo(() => rootLoad())).toBe('/es/texts')
	})

	it('lets a direct valid Language URL override the stored preference', () => {
		localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'es')

		loadResult(() => languageLayoutLoad({ params: { lang: 'it' } } as never))

		expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('it')
		expect(redirectedTo(() => legacyWordsLoad())).toBe('/it/words')
	})

	it('allows supported Languages through the language layout', () => {
		const spanish = loadResult(() => languageLayoutLoad({ params: { lang: 'es' } } as never))
		expect(spanish.error).toBeUndefined()
		expect(spanish.result).toEqual({ language: { code: 'es', name: 'Spanish' } })

		const italian = loadResult(() => languageLayoutLoad({ params: { lang: 'it' } } as never))
		expect(italian.error).toBeUndefined()
		expect(italian.result).toEqual({ language: { code: 'it', name: 'Italian' } })
	})

	it('rejects unsupported Languages with a not-found outcome without changing the preference', () => {
		localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'it')

		for (const lang of ['fr', 'bogus']) {
			const { error } = loadResult(() => languageLayoutLoad({ params: { lang } } as never))
			expect(isHttpError(error)).toBe(true)
			if (isHttpError(error)) expect(error.status).toBe(404)
		}
		expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('it')
	})
})
