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
				const languageObject = language === 'it' ? italian : spanish
				const text = await provided.text.createText(languageObject, {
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
				setup: async (provided: Services) => {
					await provided.reader.ensureReader(spanish)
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
			const text = await services.text.getText(spanish, textId)
			const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
			await services.word.markWordKnown(spanish, word('uno').id)
			await services.word.markWordDifficult(spanish, word('dos').id)
			await services.text.completeText(spanish, textId)
		})

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('33% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')
	})

	it('shows zero newly known and no newly known words when re-completing finds no new Words', async () => {
		await renderSummaryPage('hola hola', async (services, textId) => {
			await services.text.completeText(spanish, textId)
			const text = await services.text.getText(spanish, textId)
			const hola = text!.words.find((tw) => tw.name === 'hola')!.word!
			await services.word.markWordDifficult(spanish, hola.id)
			await services.text.completeText(spanish, textId)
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
				const text = await services.text.getText(spanish, textId)
				const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
				await services.word.markWordKnown(spanish, word('uno').id)
				await services.word.markWordDifficult(spanish, word('dos').id)
				await services.text.completeText(spanish, textId)
			},
		)
		const text = (await services.text.getText(spanish, mockPageParams.id))!
		const word = (name: string) => text.words.find((tw) => tw.name === name)!.word!

		await services.word.markWordUnknown(spanish, word('tres').id)
		flushSync()

		await expect.element(pageTest.getByText('1 newly known')).toBeVisible()
		await expect.element(pageTest.getByText('1 difficult remaining')).toBeVisible()
		await expect.element(pageTest.getByText('83% unfamiliar')).toBeVisible()
		await expect.element(pageTest.getByTestId('newly-known-word')).toHaveTextContent('tres')

		await services.word.markWordKnown(spanish, word('dos').id)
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
				const text = await provided.text.getText(italian, textId)
				const word = (name: string) => text!.words.find((tw) => tw.name === name)!.word!
				await provided.word.markWordKnown(italian, word('uno').id)
				await provided.word.markWordDifficult(italian, word('due').id)
				await provided.text.completeText(italian, textId)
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
		expect(await services.text.getText(spanish, mockPageParams.id)).toBeUndefined()
	})
})
