import { redirect } from '@sveltejs/kit'
import * as languages from '#lib/app/languages'

export function redirectToDefaultLanguage(path: string) {
	redirect(307, `/${languages.DEFAULT_LANGUAGE_CODE}${path}`)
}
