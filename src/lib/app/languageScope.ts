import { readerIdFor } from '#lib/domain'
import { DEFAULT_LANGUAGE, DEFAULT_USER, findLanguage } from './languages'

export function languageScope(requestedLanguage: string | undefined) {
	const language = findLanguage(requestedLanguage) ?? DEFAULT_LANGUAGE

	return {
		language,
		languageCode: language.code,
		readerId: readerIdFor(DEFAULT_USER.id, language.code),
	}
}
