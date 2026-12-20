import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { Services } from '#lib/services'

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
		mockPageParams.lang = 'es'
	})

	async function renderSummaryPage(
		content: string,
		afterCreate?: (services: Services, textId: string) => Promise<void>,
		language = 'es',
	) {
		let servicesRef: Services | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		const setup = async (provided: Services) => {
			servicesRef = provided
			try {
				const text = await provided.text.createText(`1:${language}`, {
					title: 'title',
					content,
				})
				mockPageParams.id = text.id
				await afterCreate?.(provided, text.id)
				resolveReady()
			} catch (error) {
				rejectReady(error)
			}
		}

		render(TestRuntime, { props: { setup, component: Page } })
		await ready

		if (!servicesRef) throw new Error('Runtime not ready')
		return { services: servicesRef }
	}

	it('shows a not-found state instead of crashing when the Text is missing', async () => {
		mockPageParams.id = 'missing'
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: Page,
				setup: async () => {
					resolveReady()
				},
			},
		})
		await ready
		flushSync()

		await expect.element(pageTest.getByText('Text not found.')).toBeVisible()
	})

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
		await renderSummaryPage('uno dos dos tres, tres tres!', async (services, textId) => {
			const text = await services.text.getText('1:es', textId)
			const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
			await services.word.markWordKnown('1:es', word('uno').id)
			await services.word.markWordDifficult('1:es', word('dos').id)
			await services.text.completeText('1:es', textId)
		})

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('33% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')
	})

	it('shows zero newly known and no newly known words when re-completing finds no new Words', async () => {
		await renderSummaryPage('hola hola', async (services, textId) => {
			await services.text.completeText('1:es', textId)
			const text = await services.text.getText('1:es', textId)
			const hola = text!.words.find((tw) => tw.name === 'hola')!.word!
			await services.word.markWordDifficult('1:es', hola.id)
			await services.text.completeText('1:es', textId)
		})

		await expect.element(pageTest.getByText('0 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('100% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByText('No newly known words.')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).not.toBeInTheDocument()
	})

	it('keeps historical newly known words while updating live difficult and unfamiliar stats', async () => {
		const { services } = await renderSummaryPage(
			'uno dos dos tres, tres tres!',
			async (services, textId) => {
				const text = await services.text.getText('1:es', textId)
				const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
				await services.word.markWordKnown('1:es', word('uno').id)
				await services.word.markWordDifficult('1:es', word('dos').id)
				await services.text.completeText('1:es', textId)
			},
		)
		const text = (await services.text.getText('1:es', mockPageParams.id))!
		const word = (name: string) => text.words.find((tw) => tw.name === name)!.word!

		await services.word.markWordUnknown('1:es', word('tres').id)
		flushSync()

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('83% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')

		await services.word.markWordKnown('1:es', word('dos').id)
		flushSync()

		await expect.element(pageTest.getByText('0 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('50% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')
	})

	it('shows the completion summary and Italian links for an Italian Text', async () => {
		mockPageParams.lang = 'it'
		const { services } = await renderSummaryPage(
			'uno due due tre, tre tre!',
			async (provided, textId) => {
				const text = await provided.text.getText('1:it', textId)
				const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
				await provided.word.markWordKnown('1:it', word('uno').id)
				await provided.word.markWordDifficult('1:it', word('due').id)
				await provided.text.completeText('1:it', textId)
			},
			'it',
		)

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('33% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tre')
		await expect
			.element(pageTest.getByRole('link', { name: 'Back to text' }))
			.toHaveAttribute('href', `/it/texts/${mockPageParams.id}`)
		await expect
			.element(pageTest.getByRole('link', { name: 'Back to texts' }))
			.toHaveAttribute('href', '/it/texts')
		expect(await services.text.getText('1:es', mockPageParams.id)).toBeUndefined()
	})
})
