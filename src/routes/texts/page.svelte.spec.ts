import { afterEach, describe, expect, it } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import * as services from '#lib/services'
import type { IUnitOfWork } from '#lib/services'

describe('texts list', () => {
	afterEach(() => {
		flushSync()
	})

	async function renderTextsPage(setup?: (uow: IUnitOfWork) => Promise<void>) {
		let uow: IUnitOfWork | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async (provided: IUnitOfWork) => {
					uow = provided
					try {
						await setup?.(provided)
						resolveReady()
					} catch (error) {
						rejectReady(error)
					}
				},
			},
		})
		await ready

		if (!uow) throw new Error('Runtime not ready')
		return { uow }
	}

	it('shows each text title with its unfamiliar count and percentage, updating live', async () => {
		const { uow } = await renderTextsPage(async (uow) => {
			await services.createText(uow, '1', {
				title: 'hola',
				content: 'hola amigo como estas',
			})
			await services.createText(uow, '1', { title: 'adios', content: 'adios mi amor' })
		})

		await expect.element(pageTest.getByRole('link', { name: 'hola' })).toBeVisible()
		await expect.element(pageTest.getByRole('link', { name: 'adios' })).toBeVisible()
		await expect.element(pageTest.getByText('4 unfamiliar · 100%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()

		const holaWord = uow.readers.get('1')!.words.find((word) => word.name === 'hola')!
		await services.markWordKnown(uow, holaWord.id)
		flushSync()

		await expect.element(pageTest.getByText('3 unfamiliar · 75%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()
	})
})
