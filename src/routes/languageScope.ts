import * as catalogue from '#lib/catalogue/languages'

export function languageScope(requestedLanguage: string | undefined) {
	const language = catalogue.findLanguage(requestedLanguage) ?? catalogue.DEFAULT_LANGUAGE

	return {
		language,
		languageCode: language.code,
	}
}
