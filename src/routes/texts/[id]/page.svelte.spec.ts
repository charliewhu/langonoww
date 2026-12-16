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

describe('text reader', () => {
	afterEach(() => {
		flushSync()
	})

	async function renderTextPage(
		content: string,
		afterCreate?: (uow: IUnitOfWork) => Promise<void>,
	) {
		let uow: IUnitOfWork | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		const setup = async (provided: IUnitOfWork) => {
			uow = provided
			try {
				const text = await services.createText(uow, '1', { title: 'title', content })
				mockPageParams.id = text.id
				await afterCreate?.(uow)
				resolveReady()
			} catch (error) {
				rejectReady(error)
			}
		}

		render(TestRuntime, { props: { setup, component: Page } })
		await ready

		if (!uow) throw new Error('Runtime not ready')
		return { uow }
	}

	it('clicking a word saves it to difficult words', async () => {
		const { uow } = await renderTextPage('new content')

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		// expect difficult-words to be 1
		const diffWords = await services.getDifficultWordsCount(uow)
		expect(diffWords).toEqual(1)
	})

	it('clicking a difficult word adds it to known words', async () => {
		const { uow } = await renderTextPage('new content', async (uow) => {
			const text = await services.getText(uow, mockPageParams.id)
			if (!text) throw new Error('Text not found')
			await services.markWordDifficult(uow, text.words[0].word!.id)
		})

		expect(await services.getDifficultWordsCount(uow)).toEqual(1)
		expect(await services.getKnownWordsCount(uow)).toEqual(0)

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		// expect difficult-words to be 0
		expect(await services.getDifficultWordsCount(uow)).toEqual(0)

		// known words still should be incremented
		expect(await services.getKnownWordsCount(uow)).toEqual(1)
	})

	it('renders multi-line text with punctuation by token kind', async () => {
		await renderTextPage('hello, world\nnext!')

		await expect.element(pageTest.getByRole('button', { name: 'hello' })).toBeVisible()
		await expect.element(pageTest.getByRole('button', { name: 'world' })).toBeVisible()
		await expect.element(pageTest.getByRole('button', { name: 'next' })).toBeVisible()
		expect(document.querySelectorAll('br')).toHaveLength(1)
		expect(document.querySelector('.\\-ml-0\\.5')).toBeNull()
	})
})
