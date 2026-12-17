import { redirect } from '@sveltejs/kit'
import { DEFAULT_LANGUAGE_CODE } from '#lib/domain'

export function redirectToDefaultLanguage(path: string) {
	redirect(307, `/${DEFAULT_LANGUAGE_CODE}${path}`)
}
