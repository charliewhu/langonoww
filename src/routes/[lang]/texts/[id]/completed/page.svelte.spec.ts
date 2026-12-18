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

	async function renderSummaryPage(
		content: string,
		afterCreate?: (uow: IUnitOfWork, textId: string) => Promise<void>,
	) {
		let uowRef: IUnitOfWork | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		const setup = async (uow: IUnitOfWork) => {
			uowRef = uow
			try {
				const text = await services.createText(uow, '1:es', { title: 'title', content })
				mockPageParams.id = text.id
				await afterCreate?.(uow, text.id)
				resolveReady()
			} catch (error) {
				rejectReady(error)
			}
		}

		render(TestRuntime, { props: { setup, component: Page } })
		await ready

		if (!uowRef) throw new Error('Runtime not ready')
		return { uow: uowRef }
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

	it('shows the completion summary returned by the service', async () => {
		await renderSummaryPage('uno dos dos tres, tres tres!', async (uow, textId) => {
			const text = await services.getText(uow, '1:es', textId)
			const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
			await services.markWordKnown(uow, '1:es', word('uno').id)
			await services.markWordDifficult(uow, '1:es', word('dos').id)
			await services.completeText(uow, '1:es', textId)
		})

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('33% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')
	})

	it('keeps historical newly known words while updating live difficult and unfamiliar stats', async () => {
		const { uow } = await renderSummaryPage('uno dos dos tres, tres tres!', async (uow, textId) => {
			const text = await services.getText(uow, '1:es', textId)
			const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
			await services.markWordKnown(uow, '1:es', word('uno').id)
			await services.markWordDifficult(uow, '1:es', word('dos').id)
			await services.completeText(uow, '1:es', textId)
		})
		const text = (await services.getText(uow, '1:es', mockPageParams.id))!
		const word = (name: string) => text.words.find((tw) => tw.name === name)!.word!

		await services.markWordUnknown(uow, '1:es', word('tres').id)
		flushSync()

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('83% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')

		await services.markWordKnown(uow, '1:es', word('dos').id)
		flushSync()

		await expect.element(pageTest.getByText('0 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('50% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')
	})
})
