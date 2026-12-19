import { resolve } from '$app/paths'

export type LanguageSection =
	| { readonly name: 'texts' }
	| { readonly name: 'texts/add' }
	| { readonly name: 'words' }
	| { readonly name: 'text-detail'; readonly id: string }
	| { readonly name: 'text-completed'; readonly id: string }

function languagePathSuffix(pathname: string, languageCode: string) {
	const prefix = `/${languageCode}`
	if (pathname === prefix) return ''
	if (!pathname.startsWith(`${prefix}/`)) return ''
	return pathname.slice(prefix.length)
}

export function languageSection(pathname: string, currentLanguageCode: string) {
	const suffix = languagePathSuffix(pathname, currentLanguageCode)
	if (suffix === '/texts') return { name: 'texts' } satisfies LanguageSection
	if (suffix === '/texts/add') return { name: 'texts/add' } satisfies LanguageSection
	if (suffix === '/words') return { name: 'words' } satisfies LanguageSection

	const completed = suffix.match(/^\/texts\/([^/]+)\/completed$/)
	if (completed) {
		return {
			name: 'text-completed',
			id: decodeURIComponent(completed[1]),
		} satisfies LanguageSection
	}

	const detail = suffix.match(/^\/texts\/([^/]+)$/)
	if (detail) {
		return { name: 'text-detail', id: decodeURIComponent(detail[1]) } satisfies LanguageSection
	}

	return { name: 'texts' } satisfies LanguageSection
}

export function languageHref({
	pathname,
	currentLanguageCode,
	targetLanguageCode,
}: {
	pathname: string
	currentLanguageCode: string
	targetLanguageCode: string
}) {
	const section = languageSection(pathname, currentLanguageCode)
	const lang = targetLanguageCode

	if (section.name === 'texts/add') return resolve('/[lang]/texts/add', { lang })
	if (section.name === 'words') return resolve('/[lang]/words', { lang })
	if (targetLanguageCode === currentLanguageCode) {
		if (section.name === 'text-detail') {
			return resolve('/[lang]/texts/[id]', { lang, id: section.id })
		}
		if (section.name === 'text-completed') {
			return resolve('/[lang]/texts/[id]/completed', { lang, id: section.id })
		}
	}
	return resolve('/[lang]/texts', { lang })
}
