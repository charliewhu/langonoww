import { Language, User, readerIdFor } from '#lib/domain'

const supportedLanguageList: readonly Language[] = [new Language({ code: 'es', name: 'Spanish' })]

export const DEFAULT_USER = User.reconstitute({ id: '1' })
export const DEFAULT_LANGUAGE = supportedLanguageList[0]
export const DEFAULT_LANGUAGE_CODE = DEFAULT_LANGUAGE.code
export const DEFAULT_READER_ID = readerIdFor(DEFAULT_USER.id, DEFAULT_LANGUAGE_CODE)

export function supportedLanguages() {
	return [...supportedLanguageList]
}

export function findLanguage(code: string | undefined) {
	return supportedLanguageList.find((language) => language.code === code)
}
