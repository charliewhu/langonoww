import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import * as services from '#lib/services'
import type { IUnitOfWork } from '#lib/services'
import { createStoreWithSchema, seedDefaults, seedDictionary } from '#lib/adapters/db'
import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'

const dictionarySeed: SpanishDictionarySeed = {
	version: 1,
	language: 'es',
	source: {
		repository: 'fixture',
		commit: '0'.repeat(40),
		attribution: 'fixture',
		license: 'fixture',
	},
	entries: [
		{
			headword: 'hola',
			partOfSpeech: 'interj',
			frequency: 600,
			translations: ['hello', 'hi'],
			forms: ['hola'],
		},
		{
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 500,
			translations: ['friend', 'partner'],
			forms: ['amigo', 'amigos'],
		},
		{
			headword: 'venir',
			partOfSpeech: 'v',
			frequency: 900,
			translations: ['to come'],
			forms: ['venir', 'vino'],
		},
		{
			headword: 'vino',
			partOfSpeech: 'n',
			frequency: 100,
			translations: ['wine', 'wines', 'red', 'grape', 'drink', 'extra'],
			forms: ['vino'],
		},
		{
			headword: 'vino',
			partOfSpeech: 'v',
			frequency: 50,
			translations: ['to come'],
			forms: ['vino'],
		},
	],
}

function createSeededStore() {
	const store = createStoreWithSchema()
	seedDefaults(store)
	seedDictionary(store, dictionarySeed)
	return store
}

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

		const store = createSeededStore()
		render(TestRuntime, { props: { store, setup, component: Page } })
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

	it('shows Word status and Translation lines with part of speech in the Word tooltip', async () => {
		await renderTextPage('hola')

		await expect.element(pageTest.getByText('Word status: unknown')).toBeVisible()
		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()
		await expect.element(pageTest.getByText('hi (interj)')).toBeVisible()
	})

	it('orders Translation lines by ranked matches, keeps them distinct and caps them at five', async () => {
		await renderTextPage('vino')

		await expect.element(pageTest.getByText('Word status: unknown')).toBeVisible()
		const tooltipText = pageTest.getByRole('tooltip').element().textContent ?? ''
		const lines = ['to come (v)', 'wine (n)', 'wines (n)', 'red (n)', 'grape (n)']
		for (const line of lines) {
			expect(tooltipText).toContain(line)
		}
		expect(tooltipText).not.toContain('drink (n)')
		expect(tooltipText).not.toContain('extra (n)')
		expect(tooltipText.split('to come (v)')).toHaveLength(2)

		const positions = lines.map((line) => tooltipText.indexOf(line))
		expect(positions).toEqual([...positions].sort((a, b) => a - b))
	})

	it('resolves inflected forms to their lemma Translations', async () => {
		await renderTextPage('amigos')

		await expect.element(pageTest.getByText('friend (n)')).toBeVisible()
		await expect.element(pageTest.getByText('partner (n)')).toBeVisible()
	})

	it('shows No translation when a Word has no dictionary match', async () => {
		await renderTextPage('new')

		await expect.element(pageTest.getByText('Word status: unknown')).toBeVisible()
		await expect.element(pageTest.getByText('No translation')).toBeVisible()
	})

	it('keeps showing Translations when a Word is Known or Difficult', async () => {
		await renderTextPage('hola')

		await pageTest.getByRole('button', { name: 'hola' }).click()
		flushSync()

		await expect.element(pageTest.getByText('Word status: known')).toBeVisible()
		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()

		await pageTest.getByRole('button', { name: 'hola' }).click()
		flushSync()

		await expect.element(pageTest.getByText('Word status: difficult')).toBeVisible()
		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()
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
