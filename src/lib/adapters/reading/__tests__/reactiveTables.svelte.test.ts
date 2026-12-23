import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import ReactiveReaderProbe from '#lib/test-utils/ReactiveReaderProbe.svelte'
import { Language } from '#lib/domain'
import type { Services } from '#lib/services'

const spanish = new Language({ code: 'es', name: 'Spanish' })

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
					await provided.text.createText(spanish, {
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

		const [word] = await services.word.getWords(spanish)
		await services.word.markWordKnown(spanish, word.id)
		flushSync()

		await expect.element(page.getByTestId('word-status')).toHaveTextContent('hola: known')
	})
})
