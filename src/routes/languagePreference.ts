import * as catalogue from '#lib/catalogue/languages'

export const LANGUAGE_PREFERENCE_KEY = 'langonoww.language'

export function rememberedLanguageCode() {
	try {
		const stored = globalThis.localStorage?.getItem(LANGUAGE_PREFERENCE_KEY)
		return catalogue.findLanguage(stored ?? undefined)?.code ?? catalogue.DEFAULT_LANGUAGE_CODE
	} catch {
		return catalogue.DEFAULT_LANGUAGE_CODE
	}
}

export function rememberLanguage(code: string) {
	if (!catalogue.findLanguage(code)) return

	try {
		globalThis.localStorage?.setItem(LANGUAGE_PREFERENCE_KEY, code)
	} catch {
		return
	}
}
