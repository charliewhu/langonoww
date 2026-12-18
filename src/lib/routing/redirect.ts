import { redirect } from '@sveltejs/kit'
import { DEFAULT_LANGUAGE_CODE } from '#lib/app/languages'

export function redirectToDefaultLanguage(path: string) {
	redirect(307, `/${DEFAULT_LANGUAGE_CODE}${path}`)
}
