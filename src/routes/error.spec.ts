import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import ErrorPage from './+error.svelte'

const mockPageState = vi.hoisted(() => ({
	status: 404 as number,
	error: { message: '' } as { message?: string } | undefined,
}))

vi.mock('$app/state', () => ({
	page: mockPageState,
}))

describe('error page', () => {
	afterEach(() => {
		flushSync()
	})

	it('shows Not found for an unsupported Language', async () => {
		mockPageState.status = 404
		mockPageState.error = { message: 'Language not found' }

		render(ErrorPage)
		flushSync()

		await expect.element(pageTest.getByRole('heading', { name: 'Not found' })).toBeVisible()
		await expect
			.element(pageTest.getByText('This page or Language is not available.'))
			.toBeVisible()
	})

	it('shows the error message for other failures', async () => {
		mockPageState.status = 500
		mockPageState.error = { message: 'Something broke' }

		render(ErrorPage)
		flushSync()

		await expect
			.element(pageTest.getByRole('heading', { name: 'Something went wrong' }))
			.toBeVisible()
		await expect.element(pageTest.getByText('Something broke')).toBeVisible()
	})
})
