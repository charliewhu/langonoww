import * as domain from '#lib/domain'
import * as catalogue from '#lib/catalogue/languages'
import * as defaultUser from './defaultUser'

export function languageScope(requestedLanguage: string | undefined) {
	const language = catalogue.findLanguage(requestedLanguage) ?? catalogue.DEFAULT_LANGUAGE

	return {
		language,
		languageCode: language.code,
		readerId: domain.readerIdFor(defaultUser.DEFAULT_USER.id, language.code),
	}
}
