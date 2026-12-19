import { describe, expect, it } from 'vitest'
import { isHttpError, isRedirect } from '@sveltejs/kit'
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

describe('language routing', () => {
	it('redirects / to the Spanish texts section', () => {
		expect(redirectedTo(() => rootLoad())).toBe('/es/texts')
	})

	it('redirects legacy language-less routes to their /es equivalents', () => {
		expect(redirectedTo(() => legacyTextsLoad())).toBe('/es/texts')
		expect(redirectedTo(() => legacyAddTextLoad())).toBe('/es/texts/add')
		expect(redirectedTo(() => legacyTextLoad({ params: { id: 'text-1' } } as never))).toBe(
			'/es/texts/text-1',
		)
		expect(redirectedTo(() => legacyCompletedLoad({ params: { id: 'text-1' } } as never))).toBe(
			'/es/texts/text-1/completed',
		)
		expect(redirectedTo(() => legacyWordsLoad())).toBe('/es/words')
	})

	it('allows supported Languages through the language layout', () => {
		const spanish = loadResult(() => languageLayoutLoad({ params: { lang: 'es' } } as never))
		expect(spanish.error).toBeUndefined()
		expect(spanish.result).toEqual({ language: { code: 'es', name: 'Spanish' } })

		const italian = loadResult(() => languageLayoutLoad({ params: { lang: 'it' } } as never))
		expect(italian.error).toBeUndefined()
		expect(italian.result).toEqual({ language: { code: 'it', name: 'Italian' } })
	})

	it('rejects unsupported Languages with a not-found outcome', () => {
		for (const lang of ['fr', 'bogus']) {
			const { error } = loadResult(() => languageLayoutLoad({ params: { lang } } as never))
			expect(isHttpError(error)).toBe(true)
			if (isHttpError(error)) expect(error.status).toBe(404)
		}
	})
})
