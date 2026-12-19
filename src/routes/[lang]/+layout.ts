import { error } from '@sveltejs/kit'
import * as languages from '#lib/app/languages'

export function load({ params }: { params: { lang: string } }) {
	const language = languages.findLanguage(params.lang)
	if (!language) error(404, 'Language not found')

	return { language: { code: language.code, name: language.name } }
}
