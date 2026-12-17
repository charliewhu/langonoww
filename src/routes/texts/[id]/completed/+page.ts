import { redirectToDefaultLanguage } from '#lib/routing/redirect'

export function load({ params }: { params: { id: string } }) {
	redirectToDefaultLanguage(`/texts/${params.id}/completed`)
}
