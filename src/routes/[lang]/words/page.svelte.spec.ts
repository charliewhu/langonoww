import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import * as services from '#lib/services'
import type { IUnitOfWork } from '#lib/services'

const mockPageParams = vi.hoisted(() => {
	return {
		lang: 'es',
	}
})

vi.mock('$app/state', async () => {
	const original = await vi.importActual('$app/state')

	return {
		...original,
		page: {
			params: mockPageParams,
		},
	}
})

describe('words list', () => {
	afterEach(() => {
		flushSync()
	})

	it('shows Words from the current Language Reader', async () => {
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async (uow: IUnitOfWork) => {
					const text = await services.createText(uow, '1:es', {
						title: 'hola',
						content: 'hola amigo',
					})
					const amigo = text.words.find((word) => word.name === 'amigo')!.word!
					await services.markWordKnown(uow, '1:es', amigo.id)
					resolveReady()
				},
			},
		})
		await ready

		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'amigo - ' }))
			.toHaveTextContent('amigo - known - seen 1 time')
		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'hola - ' }))
			.toHaveTextContent('hola - unknown - seen 0 times')
	})
})
