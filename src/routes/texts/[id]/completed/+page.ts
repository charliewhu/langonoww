import { redirect } from '@sveltejs/kit'
import { DEFAULT_LANGUAGE_CODE } from '#lib/domain'

export function load({ params }: { params: { id: string } }) {
	redirect(307, `/${DEFAULT_LANGUAGE_CODE}/texts/${params.id}/completed`)
}
