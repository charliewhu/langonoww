import * as domain from '#lib/domain'
import * as languages from '#lib/app/languages'

export function languageScope(requestedLanguage: string | undefined) {
	const language = languages.findLanguage(requestedLanguage) ?? languages.DEFAULT_LANGUAGE

	return {
		language,
		languageCode: language.code,
		readerId: domain.readerIdFor(languages.DEFAULT_USER.id, language.code),
	}
}
