import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import ReactiveReaderProbe from '#lib/test-utils/ReactiveReaderProbe.svelte'
import type { Services } from '#lib/services'

describe('TinybaseRepository reactive read path', () => {
	it('updates Svelte consumers when committed Word status changes', async () => {
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: ReactiveReaderProbe,
				setup: async (provided: Services) => {
					services = provided
					await provided.text.createText('1:es', {
						title: 'Reactive',
						content: 'hola',
					})
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect.element(page.getByTestId('word-status')).toHaveTextContent('hola: unknown')

		const [word] = await services.word.getWords('1:es')
		await services.word.markWordKnown('1:es', word.id)
		flushSync()

		await expect.element(page.getByTestId('word-status')).toHaveTextContent('hola: known')
	})
})
