import { error } from '@sveltejs/kit'
import { findLanguage } from '#lib/app/languages'

export function load({ params }: { params: { lang: string } }) {
	const language = findLanguage(params.lang)
	if (!language) error(404, 'Language not found')

	return { language: { code: language.code, name: language.name } }
}
