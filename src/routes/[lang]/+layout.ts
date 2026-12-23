import { error } from '@sveltejs/kit'
import * as catalogue from '#lib/catalogue/languages'
import * as languagePreference from '../languagePreference'

export function load({ params }: { params: { lang: string } }) {
	const language = catalogue.findLanguage(params.lang)
	if (!language) error(404, 'Language not found')

	languagePreference.rememberLanguage(language.code)

	return { language: { code: language.code, name: language.name } }
}
