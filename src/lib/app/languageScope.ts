import { DEFAULT_LANGUAGE_CODE, DEFAULT_USER_ID, Language, readerIdFor } from '#lib/domain'

export function languageScope(requestedLanguage: string | undefined) {
	const lang =
		requestedLanguage && Language.find(requestedLanguage)
			? requestedLanguage
			: DEFAULT_LANGUAGE_CODE

	return { lang, readerId: readerIdFor(DEFAULT_USER_ID, lang) }
}
