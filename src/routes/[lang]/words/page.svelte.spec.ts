import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import { Language } from '#lib/domain'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { Services } from '#lib/services'

const spanish = new Language({ code: 'es', name: 'Spanish' })
const italian = new Language({ code: 'it', name: 'Italian' })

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
		mockPageParams.lang = 'es'
	})

	it('shows Words from the current Language Reader', async () => {
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async (provided: Services) => {
					services = provided
					const text = await provided.text.createText(spanish, {
						title: 'hola',
						content: 'hola amigo',
					})
					const amigo = text.words.find((word) => word.name === 'amigo')!.word!
					await provided.word.markWordKnown(spanish, amigo.id)
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'amigo - ' }))
			.toHaveTextContent('amigo - known - seen 1 time')
		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'hola - ' }))
			.toHaveTextContent('hola - unknown - seen 0 times')

		const amigo = (await services.word.getWords(spanish)).find((word) => word.name === 'amigo')!
		await services.word.markWordDifficult(spanish, amigo.id)
		flushSync()

		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'amigo - ' }))
			.toHaveTextContent('amigo - difficult - seen 1 time')
	})

	it('shows Words from the Italian Language Reader only', async () => {
		mockPageParams.lang = 'it'
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async (provided: Services) => {
					services = provided
					const text = await provided.text.createText(italian, {
						title: 'ciao',
						content: 'ciao amico',
					})
					const amico = text.words.find((word) => word.name === 'amico')!.word!
					await provided.word.markWordKnown(italian, amico.id)
					await provided.text.createText(spanish, {
						title: 'hola',
						content: 'hola',
					})
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'amico - ' }))
			.toHaveTextContent('amico - known - seen 1 time')
		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'ciao - ' }))
			.toHaveTextContent('ciao - unknown - seen 0 times')
		await expect
			.element(pageTest.getByTestId('word-row').filter({ hasText: 'hola - ' }))
			.not.toBeInTheDocument()
	})
})
