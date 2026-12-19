import { error } from '@sveltejs/kit'
import * as languages from '#lib/app/languages'
import * as languagePreference from '#lib/app/languagePreference'

export function load({ params }: { params: { lang: string } }) {
	const language = languages.findLanguage(params.lang)
	if (!language) error(404, 'Language not found')

	languagePreference.rememberLanguage(language.code)

	return { language: { code: language.code, name: language.name } }
}
