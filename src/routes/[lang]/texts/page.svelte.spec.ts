import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { IUnitOfWork, Services } from '#lib/services'
import * as domain from '#lib/domain'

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
	})

	async function renderTextsPage(setup?: (services: Services, uow: IUnitOfWork) => Promise<void>) {
		let uow: IUnitOfWork | undefined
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
				setup: async (providedUow: IUnitOfWork, providedServices: Services) => {
					uow = providedUow
					services = providedServices
					try {
						await setup?.(providedServices, providedUow)
						resolveReady()
					} catch (error) {
						rejectReady(error)
					}
				},
			},
		})
		await ready

		if (!uow || !services) throw new Error('Runtime not ready')
		return { uow, services }
	}

	it('shows each text title with its unfamiliar count and percentage, updating live', async () => {
		const { services } = await renderTextsPage(async (services) => {
			await services.text.createText('1:es', {
				title: 'hola',
				content: 'hola amigo como estas',
			})
			await services.text.createText('1:es', { title: 'adios', content: 'adios mi amor' })
		})

		await expect.element(pageTest.getByRole('link', { name: 'hola' })).toBeVisible()
		await expect.element(pageTest.getByRole('link', { name: 'adios' })).toBeVisible()
		await expect.element(pageTest.getByText('4 unfamiliar · 100%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()

		const holaWord = (await services.word.getWords('1:es')).find((word) => word.name === 'hola')!
		await services.word.markWordKnown('1:es', holaWord.id)
		flushSync()

		await expect.element(pageTest.getByText('3 unfamiliar · 75%')).toBeVisible()
		await expect.element(pageTest.getByText('3 unfamiliar · 100%')).toBeVisible()
	})

	it('links stay within the current Language section', async () => {
		let textId = ''
		await renderTextsPage(async (services) => {
			const text = await services.text.createText('1:es', { title: 'hola', content: 'hola' })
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

		await renderTextsPage(async (_services, uow) => {
			const reader = domain.Reader.create({
				user: domain.User.reconstitute({ id: '1' }),
				language: new domain.Language({ code: 'es', name: 'Spanish' }),
			})
			const completedSource = reader.addText({
				id: 'completed',
				title: 'completed',
				content: 'hola',
			})
			const incomplete = reader.addText({ id: 'open', title: 'open', content: 'adios' })
			const completed = domain.Text.reconstitute({
				id: completedSource.id,
				title: completedSource.title,
				content: completedSource.content,
				words: completedSource.words,
				firstCompletedAt,
				lastCompletedAt,
				completionCount: 2,
			})

			uow.readers.save(
				domain.Reader.reconstitute({
					user: domain.User.reconstitute({ id: '1' }),
					language: new domain.Language({ code: 'es', name: 'Spanish' }),
					texts: [completed, incomplete],
					words: [...reader.words],
				}),
			)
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
})
