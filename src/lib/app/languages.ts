import * as domain from '#lib/domain'

const supportedLanguageList: readonly domain.Language[] = [
	new domain.Language({ code: 'es', name: 'Spanish' }),
	new domain.Language({ code: 'it', name: 'Italian' }),
]

export const DEFAULT_USER = domain.User.reconstitute({ id: '1' })
export const DEFAULT_LANGUAGE = supportedLanguageList[0]
export const DEFAULT_LANGUAGE_CODE = DEFAULT_LANGUAGE.code
export const DEFAULT_READER_ID = domain.readerIdFor(DEFAULT_USER.id, DEFAULT_LANGUAGE_CODE)

export function supportedLanguages() {
	return [...supportedLanguageList]
}

export function findLanguage(code: string | undefined) {
	return supportedLanguageList.find((language) => language.code === code)
}
