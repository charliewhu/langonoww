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
		mockPageParams.lang = 'es'
	})

	it('adds a Text to the current Language Reader and returns to its texts list', async () => {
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
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await pageTest.getByLabelText('Title').fill('hola')
		await pageTest.getByLabelText('Content').fill('hola amigo')
		await pageTest.getByRole('button', { name: 'Create' }).click()
		flushSync()

		await expect
			.element(pageTest.getByRole('link', { name: 'Back to texts' }))
			.toHaveAttribute('href', '/es/texts')
		expect(services.reader.getReader(spanish)!.texts.map((text) => text.title)).toEqual(['hola'])
		expect(mockGoto).toHaveBeenCalledWith('/es/texts')
	})

	it('adds a Text to the Italian Reader and returns to the Italian texts list', async () => {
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
					await provided.reader.ensureReader(spanish)
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await pageTest.getByLabelText('Title').fill('ciao')
		await pageTest.getByLabelText('Content').fill('ciao amico')
		await pageTest.getByRole('button', { name: 'Create' }).click()
		flushSync()

		await expect
			.element(pageTest.getByRole('link', { name: 'Back to texts' }))
			.toHaveAttribute('href', '/it/texts')
		expect(services.reader.getReader(italian)!.texts.map((text) => text.title)).toEqual(['ciao'])
		expect(services.reader.getReader(spanish)!.texts).toEqual([])
		expect(mockGoto).toHaveBeenCalledWith('/it/texts')
	})
})
