import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import * as services from '#lib/services'

const mockPageParams = vi.hoisted(() => {
	return {
		lang: 'es',
		id: '1',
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

describe('completion summary', () => {
	afterEach(() => {
		flushSync()
	})

	async function renderSummaryPage(content: string) {
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		const setup = async (uow: Parameters<typeof services.createText>[0]) => {
			try {
				const text = await services.createText(uow, '1:es', { title: 'title', content })
				mockPageParams.id = text.id
				resolveReady()
			} catch (error) {
				rejectReady(error)
			}
		}

		render(TestRuntime, { props: { setup, component: Page } })
		await ready
	}

	it('shows a not completed yet state when visiting a never-completed text', async () => {
		await renderSummaryPage('hola amigo')

		await expect.element(pageTest.getByText('This text has not been completed yet.')).toBeVisible()
		await expect
			.element(pageTest.getByRole('link', { name: 'Back to text' }))
			.toHaveAttribute('href', `/es/texts/${mockPageParams.id}`)
		await expect
			.element(pageTest.getByRole('link', { name: 'Back to texts' }))
			.toHaveAttribute('href', '/es/texts')
		await expect.element(pageTest.getByText('Text completed')).not.toBeInTheDocument()
		await expect.element(pageTest.getByTestId('summary-newly-known')).not.toBeInTheDocument()
	})
})
