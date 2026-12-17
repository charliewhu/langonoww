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
		lang: 'es',
		id: '1',
	}
})

const mockGoto = vi.hoisted(() => vi.fn(async () => {}))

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
				const text = await services.createText(uow, '1:es', { title: 'title', content })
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

	it('shows unfamiliar count and percentage and updates when a word becomes known', async () => {
		await renderTextPage('new content')

		await expect.element(pageTest.getByText('2 unfamiliar · 100%')).toBeVisible()

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		await expect.element(pageTest.getByText('1 unfamiliar · 50%')).toBeVisible()
	})

	it('clicking a word with unknown status marks it as known', async () => {
		const { uow } = await renderTextPage('new content')

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.getKnownWordsCount(uow, '1:es')).toEqual(1)
		expect(await services.getDifficultWordsCount(uow, '1:es')).toEqual(0)
	})

	it('clicking a known word marks it as difficult', async () => {
		const { uow } = await renderTextPage('new content', async (uow) => {
			const text = await services.getText(uow, '1:es', mockPageParams.id)
			if (!text) throw new Error('Text not found')
			await services.markWordKnown(uow, '1:es', text.words[0].word!.id)
		})

		expect(await services.getKnownWordsCount(uow, '1:es')).toEqual(1)
		expect(await services.getDifficultWordsCount(uow, '1:es')).toEqual(0)

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.getKnownWordsCount(uow, '1:es')).toEqual(0)
		expect(await services.getDifficultWordsCount(uow, '1:es')).toEqual(1)
	})

	it('clicking a difficult word marks it as unknown', async () => {
		const { uow } = await renderTextPage('new content', async (uow) => {
			const text = await services.getText(uow, '1:es', mockPageParams.id)
			if (!text) throw new Error('Text not found')
			await services.markWordDifficult(uow, '1:es', text.words[0].word!.id)
		})

		expect(await services.getDifficultWordsCount(uow, '1:es')).toEqual(1)
		expect(await services.getKnownWordsCount(uow, '1:es')).toEqual(0)

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.getDifficultWordsCount(uow, '1:es')).toEqual(0)
		expect(await services.getKnownWordsCount(uow, '1:es')).toEqual(0)
	})

	it('renders multi-line text with punctuation and newlines', async () => {
		await renderTextPage('hello, world\nnext!')

		await expect.element(pageTest.getByRole('button', { name: 'hello' })).toBeVisible()
		await expect.element(pageTest.getByRole('button', { name: 'world' })).toBeVisible()
		await expect.element(pageTest.getByRole('button', { name: 'next' })).toBeVisible()
		expect(document.querySelectorAll('br')).toHaveLength(1)
		expect(document.querySelector('.\\-ml-0\\.5')).toBeNull()
	})

	it('keeps Complete available on a completed text and re-completes it', async () => {
		mockGoto.mockClear()
		const { uow } = await renderTextPage('hola hola')

		await pageTest.getByRole('button', { name: 'Complete' }).click()
		flushSync()

		const completed = await services.getText(uow, '1:es', mockPageParams.id)
		expect(completed!.completed).toEqual(true)
		expect(completed!.completionCount).toEqual(1)
		expect(mockGoto).toHaveBeenCalledWith(`/es/texts/${mockPageParams.id}/completed`)

		await expect.element(pageTest.getByRole('button', { name: 'Complete' })).toBeVisible()
		await pageTest.getByRole('button', { name: 'Complete' }).click()
		flushSync()

		const reCompleted = await services.getText(uow, '1:es', mockPageParams.id)
		expect(reCompleted!.completed).toEqual(true)
		expect(reCompleted!.completionCount).toEqual(2)
	})
})
