import { error } from '@sveltejs/kit'
import { Language } from '#lib/domain'

export function load({ params }: { params: { lang: string } }) {
	const language = Language.find(params.lang)
	if (!language) error(404, 'Language not found')

	return { language: { code: language.code, name: language.name } }
}
