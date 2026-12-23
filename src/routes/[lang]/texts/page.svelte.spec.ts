import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import { createReadingStoreWithSchema, type ReadingStore } from '#lib/adapters/reading/schema'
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

describe('texts list', () => {
	afterEach(() => {
		flushSync()
		mockPageParams.lang = 'es'
	})

	async function renderTextsPage(
		setup?: (services: Services) => Promise<void>,
		{ store }: { store?: ReadingStore } = {},
	) {
		let services: Services | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		render(TestRuntime, {
			props: {
				component: Page,
				store,
				setup: async (providedServices: Services) => {
					services = providedServices
					try {
						await setup?.(providedServices)
						resolveReady()
					} catch (error) {
						rejectReady(error)
					}
				},
			},
		})
		await ready

		if (!services) throw new Error('Runtime not ready')
		return { services }
	}

	it('shows each text title with its unfamiliar count and percentage, updating live', async () => {
		const { services } = await renderTextsPage(async (services) => {
			await services.text.createText(spanish, {
				title: 'hola',
				content: 'hola amigo como estas',
			})
			await services.text.createText(spanish, { title: 'adios', content: 'adios mi amor' })
		})

		await expect.element(pageTest.getByRole('link', { name: 'hola' })).toBeVisible()
		await expect.element(pageTest.getByRole('link', { name: 'adios' })).toBeVisible()
		await expect.element(pageTest.getByText('4 unfamiliar · 100%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()

		const holaWord = (await services.word.getWords(spanish)).find((word) => word.name === 'hola')!
		await services.word.markWordKnown(spanish, holaWord.id)
		flushSync()

		await expect.element(pageTest.getByText('3 unfamiliar · 75%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()
	})

	it('shows a loading state while the Reader does not exist yet', async () => {
		const store = createReadingStoreWithSchema()
		await renderTextsPage(
			async () => {
				store.delRow('readers', '1:es')
			},
			{ store },
		)

		await expect.element(pageTest.getByText('Loading texts...')).toBeVisible()
	})

	it('links stay within the current Language section', async () => {
		let textId = ''
		await renderTextsPage(async (services) => {
			const text = await services.text.createText(spanish, { title: 'hola', content: 'hola' })
			textId = text.id
		})

		await expect
			.element(pageTest.getByRole('link', { name: 'Add Text' }))
			.toHaveAttribute('href', '/es/texts/add')
		await expect
			.element(pageTest.getByRole('link', { name: 'hola' }))
			.toHaveAttribute('href', `/es/texts/${textId}`)
	})

	it('shows a Completed badge with the latest completion date only for completed texts', async () => {
		const firstCompletedAt = Date.parse('2026-01-01T12:00:00.000Z')
		const lastCompletedAt = Date.parse('2026-01-03T12:00:00.000Z')

		await renderTextsPage(async (services) => {
			const completed = await services.text.createText(spanish, {
				title: 'completed',
				content: 'hola',
			})
			await services.text.createText(spanish, { title: 'open', content: 'adios' })
			const now = vi.spyOn(Date, 'now')
			try {
				now.mockReturnValue(firstCompletedAt)
				await services.text.completeText(spanish, completed.id)
				now.mockReturnValue(lastCompletedAt)
				await services.text.completeText(spanish, completed.id)
			} finally {
				now.mockRestore()
			}
		})

		const completedRow = pageTest.getByRole('listitem').filter({ hasText: 'completed' })
		await expect
			.element(
				completedRow.getByText(`Completed · ${new Date(lastCompletedAt).toLocaleDateString()}`),
			)
			.toBeVisible()
		const openRow = pageTest.getByRole('listitem').filter({ hasText: 'open' })
		await expect.element(openRow.getByText('Completed', { exact: false })).not.toBeInTheDocument()
	})

	it('keeps a Completed text marked completed while its unfamiliar stats update after word changes', async () => {
		const completedAt = Date.parse('2026-01-03T12:00:00.000Z')
		await renderTextsPage(async (services) => {
			const text = await services.text.createText(spanish, {
				title: 'title',
				content: 'new content',
			})
			const now = vi.spyOn(Date, 'now')
			try {
				now.mockReturnValue(completedAt)
				await services.text.completeText(spanish, text.id)
			} finally {
				now.mockRestore()
			}
			const word = (await services.word.getWords(spanish)).find((word) => word.name === 'new')!
			await services.word.markWordDifficult(spanish, word.id)
		})

		const row = pageTest.getByRole('listitem').filter({ hasText: 'title' })
		await expect
			.element(row.getByText(`Completed · ${new Date(completedAt).toLocaleDateString()}`))
			.toBeVisible()
		await expect.element(row.getByText('1 unfamiliar · 50%')).toBeVisible()
	})

	it('lists Italian Texts with links within the Italian section', async () => {
		mockPageParams.lang = 'it'
		let italianTextId = ''
		await renderTextsPage(async (services) => {
			const italianText = await services.text.createText(italian, {
				title: 'ciao',
				content: 'ciao amico',
			})
			italianTextId = italianText.id
			await services.text.createText(spanish, { title: 'hola', content: 'hola' })
		})

		await expect
			.element(pageTest.getByRole('link', { name: 'ciao' }))
			.toHaveAttribute('href', `/it/texts/${italianTextId}`)
		await expect.element(pageTest.getByRole('link', { name: 'hola' })).not.toBeInTheDocument()
		await expect
			.element(pageTest.getByRole('link', { name: 'Add Text' }))
			.toHaveAttribute('href', '/it/texts/add')
	})
})
