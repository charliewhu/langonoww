import * as languages from '#lib/app/languages'

export const LANGUAGE_PREFERENCE_KEY = 'langonoww.language'

export function rememberedLanguageCode() {
	try {
		const stored = globalThis.localStorage?.getItem(LANGUAGE_PREFERENCE_KEY)
		return languages.findLanguage(stored ?? undefined)?.code ?? languages.DEFAULT_LANGUAGE_CODE
	} catch {
		return languages.DEFAULT_LANGUAGE_CODE
	}
}

export function rememberLanguage(code: string) {
	if (!languages.findLanguage(code)) return

	try {
		globalThis.localStorage?.setItem(LANGUAGE_PREFERENCE_KEY, code)
	} catch {
		return
	}
}
