import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import AppShellHarness from '#lib/test-utils/AppShellHarness.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { Services } from '#lib/services'

const mockPageParams = vi.hoisted(() => ({ lang: 'es' }))

vi.mock('$app/state', async () => {
	const original = await vi.importActual('$app/state')

	return {
		...original,
		page: {
			params: mockPageParams,
		},
	}
})

describe('AppShell word counts', () => {
	afterEach(() => {
		flushSync()
	})

	it('reads Known and Difficult counts through injected services and updates reactively', async () => {
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: AppShellHarness,
				setup: async (provided: Services) => {
					services = provided
					await provided.text.createText('1:es', { title: 'title', content: 'hola amigo' })
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 0')
		await expect
			.element(pageTest.getByTestId('difficult-words'))
			.toHaveTextContent('Difficult Words: 0')

		const words = await services.word.getWords('1:es')
		await services.word.markWordKnown('1:es', words[0].id)
		flushSync()

		await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 1')

		await services.word.markWordDifficult('1:es', words[0].id)
		flushSync()

		await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 0')
		await expect
			.element(pageTest.getByTestId('difficult-words'))
			.toHaveTextContent('Difficult Words: 1')
	})

	it('keeps navigation links within the current Language section', async () => {
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: AppShellHarness,
				setup: async (provided: Services) => {
					services = provided
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect
			.element(pageTest.getByRole('link', { name: 'Langonow' }))
			.toHaveAttribute('href', '/es/texts')
		await pageTest.getByText('Menu').click()
		flushSync()
		await expect
			.element(pageTest.getByRole('link', { name: 'Texts' }))
			.toHaveAttribute('href', '/es/texts')
		await expect
			.element(pageTest.getByRole('link', { name: 'Words' }))
			.toHaveAttribute('href', '/es/words')
	})
})
