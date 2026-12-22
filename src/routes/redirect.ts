import { redirect } from '@sveltejs/kit'
import * as languagePreference from './languagePreference'

export function redirectToRememberedLanguage(path: string) {
	redirect(307, `/${languagePreference.rememberedLanguageCode()}${path}`)
}
