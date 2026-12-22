import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	LANGUAGE_PREFERENCE_KEY,
	rememberLanguage,
	rememberedLanguageCode,
} from './languagePreference'

describe('language preference', () => {
	let stored: Map<string, string>

	beforeEach(() => {
		stored = new Map()
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => stored.get(key) ?? null,
			setItem: (key: string, value: string) => {
				stored.set(key, value)
			},
		})
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('remembers and reads back a supported Language code', () => {
		rememberLanguage('it')

		expect(stored.get(LANGUAGE_PREFERENCE_KEY)).toBe('it')
		expect(rememberedLanguageCode()).toBe('it')
	})

	it('ignores unsupported Language selections without replacing a valid preference', () => {
		rememberLanguage('it')
		rememberLanguage('fr')

		expect(rememberedLanguageCode()).toBe('it')
	})

	it('falls back to the default Language when no preference is stored', () => {
		expect(rememberedLanguageCode()).toBe('es')
	})

	it('falls back to the default Language when the stored preference is unsupported', () => {
		stored.set(LANGUAGE_PREFERENCE_KEY, 'fr')

		expect(rememberedLanguageCode()).toBe('es')
	})

	it('handles unavailable storage gracefully', () => {
		vi.stubGlobal('localStorage', undefined)

		expect(rememberedLanguageCode()).toBe('es')
		expect(() => rememberLanguage('it')).not.toThrow()
	})

	it('handles inaccessible storage gracefully', () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('Storage is blocked')
			},
			setItem: () => {
				throw new Error('Storage is blocked')
			},
		})

		expect(rememberedLanguageCode()).toBe('es')
		expect(() => rememberLanguage('it')).not.toThrow()
	})
})
