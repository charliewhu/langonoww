import * as redirect from '../../../redirect'

export function load({ params }: { params: { id: string } }) {
	redirect.redirectToRememberedLanguage(`/texts/${params.id}/completed`)
}
