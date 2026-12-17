import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import * as services from '#lib/services'
import type { IUnitOfWork } from '#lib/services'

const mockGoto = vi.hoisted(() => vi.fn(async () => {}))
const mockPageParams = vi.hoisted(() => {
	return {
		lang: 'es',
	}
})

vi.mock('$app/navigation', () => ({
	goto: mockGoto,
}))

vi.mock('$app/state', async () => {
	const original = await vi.importActual('$app/state')

	return {
		...original,
		page: {
			params: mockPageParams,
		},
	}
})

describe('add text', () => {
	afterEach(() => {
		flushSync()
		mockGoto.mockClear()
	})

	it('adds a Text to the current Language Reader and returns to its texts list', async () => {
		let uow: IUnitOfWork | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async (provided: IUnitOfWork) => {
					uow = provided
					resolveReady()
				},
			},
		})
		await ready
		if (!uow) throw new Error('Runtime not ready')

		await pageTest.getByLabelText('Title').fill('hola')
		await pageTest.getByLabelText('Content').fill('hola amigo')
		await pageTest.getByRole('button', { name: 'Create' }).click()
		flushSync()

		await expect
			.element(pageTest.getByRole('link', { name: 'Back to texts' }))
			.toHaveAttribute('href', '/es/texts')
		expect(services.getReader(uow, '1:es').texts.map((text) => text.title)).toEqual(['hola'])
		expect(mockGoto).toHaveBeenCalledWith('/es/texts')
	})
})
