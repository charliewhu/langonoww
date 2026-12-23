import { afterEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'

import '../../../layout.css'
import Page from './+page.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { Services } from '#lib/services'
import {
	createDictionaryStoreWithSchema,
	seedDictionary,
	type DictionarySeed,
} from '#lib/adapters/dictionary/schema'
import { createReadingStoreWithSchema } from '#lib/adapters/reading/schema'
import { createLazyDictionaryRepository } from '#lib/adapters/dictionary/lazyDictionaryRepository'
import { Language } from '#lib/domain'
import type { IDictionaryRepository } from '#lib/services'
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
	dictionaryFixtureEntries,
} from '#lib/test-utils/dictionary'

const spanish = new Language({ code: 'es', name: 'Spanish' })
const italian = new Language({ code: 'it', name: 'Italian' })

const dictionarySeed = createSpanishDictionarySeed({
	entries: [
		dictionaryFixtureEntries.hola,
		{ ...dictionaryFixtureEntries.amigo, translations: ['friend', 'partner'] },
		dictionaryFixtureEntries.venir,
		{
			...dictionaryFixtureEntries.vino,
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
})

function createSeededStores(seed: DictionarySeed = dictionarySeed) {
	const store = createReadingStoreWithSchema()
	const dictionaryStore = createDictionaryStoreWithSchema()
	seedDictionary(dictionaryStore, seed)
	return { store, dictionaryStore }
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
		mockPageParams.lang = 'es'
	})

	async function renderTextPage(
		content: string,
		afterCreate?: (services: Services) => Promise<void>,
		options: {
			language?: string
			dictionarySeed?: DictionarySeed
			dictionaryRepository?: IDictionaryRepository
		} = {},
	) {
		let services: Services | undefined
		let resolveReady!: () => void
		let rejectReady!: (error: unknown) => void
		const ready = new Promise<void>((resolve, reject) => {
			resolveReady = resolve
			rejectReady = reject
		})

		const setup = async (provided: Services) => {
			services = provided
			try {
				const language = options.language === 'it' ? italian : spanish
				const text = await provided.text.createText(language, {
					title: 'title',
					content,
				})
				mockPageParams.id = text.id
				await afterCreate?.(provided)
				resolveReady()
			} catch (error) {
				rejectReady(error)
			}
		}

		const { store, dictionaryStore } = createSeededStores(options.dictionarySeed)
		render(TestRuntime, {
			props: {
				store,
				dictionaryStore,
				dictionaryRepository: options.dictionaryRepository,
				setup,
				component: Page,
			},
		})
		await ready

		if (!services) throw new Error('Runtime not ready')
		return { services }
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

	it('shows unfamiliar count and percentage and updates when a word becomes known', async () => {
		await renderTextPage('new content')

		await expect.element(pageTest.getByText('2 unfamiliar · 100%')).toBeVisible()

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		await expect.element(pageTest.getByText('1 unfamiliar · 50%')).toBeVisible()
	})

	it('clicking a word with unknown status marks it as known', async () => {
		const { services } = await renderTextPage('new content')

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.word.getKnownWordsCount(spanish)).toEqual(1)
		expect(await services.word.getDifficultWordsCount(spanish)).toEqual(0)
	})

	it('clicking a known word marks it as difficult', async () => {
		const { services } = await renderTextPage('new content', async (services) => {
			const text = await services.text.getText(spanish, mockPageParams.id)
			if (!text) throw new Error('Text not found')
			await services.word.markWordKnown(spanish, text.words[0].word!.id)
		})

		expect(await services.word.getKnownWordsCount(spanish)).toEqual(1)
		expect(await services.word.getDifficultWordsCount(spanish)).toEqual(0)

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.word.getKnownWordsCount(spanish)).toEqual(0)
		expect(await services.word.getDifficultWordsCount(spanish)).toEqual(1)
	})

	it('clicking a difficult word marks it as unknown', async () => {
		const { services } = await renderTextPage('new content', async (services) => {
			const text = await services.text.getText(spanish, mockPageParams.id)
			if (!text) throw new Error('Text not found')
			await services.word.markWordDifficult(spanish, text.words[0].word!.id)
		})

		expect(await services.word.getDifficultWordsCount(spanish)).toEqual(1)
		expect(await services.word.getKnownWordsCount(spanish)).toEqual(0)

		await pageTest.getByRole('button', { name: 'new' }).click()
		flushSync()

		expect(await services.word.getDifficultWordsCount(spanish)).toEqual(0)
		expect(await services.word.getKnownWordsCount(spanish)).toEqual(0)
	})

	it('shows Word status and Translation lines with part of speech in the Word tooltip', async () => {
		await renderTextPage('hola')

		await expect.element(pageTest.getByText('Word status: unknown')).toBeVisible()
		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()
		await expect.element(pageTest.getByText('hi (interj)')).toBeVisible()
	})

	it('shows the Word tooltip and Translation when a Word receives keyboard focus', async () => {
		await renderTextPage('hola')
		;(document.activeElement as HTMLElement | null)?.blur()

		await userEvent.keyboard('{Tab}')

		const word = pageTest.getByRole('button', { name: 'hola' })
		const tooltip = pageTest.getByRole('tooltip')
		await expect.element(word).toHaveFocus()
		await expect.element(tooltip).toBeVisible()
		await expect.element(tooltip).toHaveStyle('opacity: 1')
		await expect.element(tooltip.getByText('Word status: unknown')).toBeVisible()
		await expect.element(tooltip.getByText('hello (interj)')).toBeVisible()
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

	it('shows Loading translations until the Language Dictionary is ready, then updates Translations', async () => {
		const spanish = new Language({ code: 'es', name: 'Spanish' })
		const { dictionaryStore } = createSeededStores()
		let releaseDictionary!: () => void
		const dictionaryReady = new Promise<void>((resolve) => {
			releaseDictionary = resolve
		})
		const dictionaryRepository = createLazyDictionaryRepository(async () => {
			await dictionaryReady
			return dictionaryStore
		})
		await renderTextPage(
			'hola',
			async () => {
				void dictionaryRepository.ensureLoaded(spanish).catch(() => {})
			},
			{ dictionaryRepository },
		)

		await expect.element(pageTest.getByText('Loading translations...')).toBeVisible()
		expect(pageTest.getByText('hello (interj)').query()).toBeNull()

		releaseDictionary()

		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()
		await expect.element(pageTest.getByText('hi (interj)')).toBeVisible()
		expect(pageTest.getByText('Loading translations...').query()).toBeNull()
	})

	it('shows Translations unavailable when the Language Dictionary fails to load', async () => {
		const spanish = new Language({ code: 'es', name: 'Spanish' })
		const dictionaryRepository = createLazyDictionaryRepository(async () => {
			throw new Error('dictionary unavailable')
		})
		await renderTextPage(
			'hola',
			async () => {
				void dictionaryRepository.ensureLoaded(spanish).catch(() => {})
			},
			{ dictionaryRepository },
		)

		await expect.element(pageTest.getByText('Translations unavailable')).toBeVisible()
		expect(pageTest.getByText('No translation').query()).toBeNull()
	})

	it('updates from Translations unavailable to Translations after the Dictionary recovers', async () => {
		const spanish = new Language({ code: 'es', name: 'Spanish' })
		const { dictionaryStore } = createSeededStores()
		let shouldFail = true
		const dictionaryRepository = createLazyDictionaryRepository(async () => {
			if (shouldFail) throw new Error('Failed to fetch')
			return dictionaryStore
		})
		await renderTextPage(
			'hola',
			async () => {
				void dictionaryRepository.ensureLoaded(spanish).catch(() => {})
			},
			{ dictionaryRepository },
		)

		await expect.element(pageTest.getByText('Translations unavailable')).toBeVisible()

		shouldFail = false
		await dictionaryRepository.ensureLoaded(spanish)

		await expect.element(pageTest.getByText('hello (interj)')).toBeVisible()
		await expect.element(pageTest.getByText('hi (interj)')).toBeVisible()
		expect(pageTest.getByText('Translations unavailable').query()).toBeNull()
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
		const { services } = await renderTextPage('hola hola')

		await pageTest.getByRole('button', { name: 'Complete' }).click()
		flushSync()

		const completed = await services.text.getText(spanish, mockPageParams.id)
		expect(completed!.completed).toEqual(true)
		expect(completed!.completionCount).toEqual(1)
		expect(mockGoto).toHaveBeenCalledWith(`/es/texts/${mockPageParams.id}/completed`)

		await expect.element(pageTest.getByRole('button', { name: 'Complete' })).toBeVisible()
		await pageTest.getByRole('button', { name: 'Complete' }).click()
		flushSync()

		const reCompleted = await services.text.getText(spanish, mockPageParams.id)
		expect(reCompleted!.completed).toEqual(true)
		expect(reCompleted!.completionCount).toEqual(2)
	})

	it('reads an Italian Text and shows inflected form Translations with short POS labels', async () => {
		mockPageParams.lang = 'it'
		const { services } = await renderTextPage('uomini amici parlano', undefined, {
			language: 'it',
			dictionarySeed: createItalianDictionarySeed(),
		})

		await expect.element(pageTest.getByRole('button', { name: 'uomini' })).toBeVisible()
		await expect.element(pageTest.getByText('man (n)')).toBeVisible()
		await expect.element(pageTest.getByText('friend (n)')).toBeVisible()
		await expect.element(pageTest.getByText('to speak (v)')).toBeVisible()

		await pageTest.getByRole('button', { name: 'amici' }).click()
		flushSync()

		expect(await services.word.getKnownWordsCount(italian)).toEqual(1)
		expect(await services.word.getKnownWordsCount(spanish)).toEqual(0)
	})

	it('shows Translations for Italian Words with apostrophe elisions via suffix fallback', async () => {
		mockPageParams.lang = 'it'
		await renderTextPage("l'uomo dell'acqua", undefined, {
			language: 'it',
			dictionarySeed: createItalianDictionarySeed(),
		})

		await expect.element(pageTest.getByRole('button', { name: "l'uomo" })).toBeVisible()
		await expect.element(pageTest.getByRole('button', { name: "dell'acqua" })).toBeVisible()
		await expect.element(pageTest.getByText('man (n)')).toBeVisible()
		await expect.element(pageTest.getByText('water (n)')).toBeVisible()
		await expect.element(pageTest.getByText('2 unfamiliar · 100%')).toBeVisible()
	})

	it('completes an Italian Text and navigates to its Italian completion route', async () => {
		mockPageParams.lang = 'it'
		mockGoto.mockClear()
		const { services } = await renderTextPage('ciao ciao', undefined, {
			language: 'it',
			dictionarySeed: createItalianDictionarySeed(),
		})

		await pageTest.getByRole('button', { name: 'Complete' }).click()
		flushSync()

		const completed = await services.text.getText(italian, mockPageParams.id)
		expect(completed!.completed).toEqual(true)
		expect(completed!.completionCount).toEqual(1)
		expect(await services.text.getText(spanish, mockPageParams.id)).toBeUndefined()
		expect(mockGoto).toHaveBeenCalledWith(`/it/texts/${mockPageParams.id}/completed`)
	})
})
