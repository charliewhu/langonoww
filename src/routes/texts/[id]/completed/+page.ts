import * as redirect from '#lib/routing/redirect'

export function load({ params }: { params: { id: string } }) {
	redirect.redirectToDefaultLanguage(`/texts/${params.id}/completed`)
}
