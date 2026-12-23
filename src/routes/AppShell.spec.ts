import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page as pageTest } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import { LANGUAGE_PREFERENCE_KEY } from './languagePreference'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import { createReadingStoreWithSchema, type ReadingStore } from '#lib/adapters/reading/schema'
import { createLazyDictionaryRepository } from '#lib/adapters/dictionary/lazyDictionaryRepository'
import { Language } from '#lib/domain'
import AppShellHarness from './AppShellHarness.svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import type { IDictionaryRepository, ISyncStatus, Services, SyncStatus } from '#lib/services'

function createMutableSyncStatus(initialStatus: SyncStatus = 'offline') {
	let status = initialStatus
	const listeners = new Set<() => void>()
	return {
		getStatus: () => status,
		subscribe(listener: () => void) {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
		setStatus(nextStatus: SyncStatus) {
			status = nextStatus
			for (const listener of [...listeners]) listener()
		},
	}
}
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
} from '#lib/test-utils/dictionary'

const spanishLanguage = new Language({ code: 'es', name: 'Spanish' })

const mockPage = vi.hoisted(() => ({
	params: { lang: 'es' },
	url: { pathname: '/es/texts' },
}))
const mockGoto = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('$app/navigation', () => ({
	goto: mockGoto,
}))

vi.mock('$app/state', async () => {
	const original = await vi.importActual('$app/state')

	return {
		...original,
		page: mockPage,
	}
})

function setPage(lang: string, pathname: string) {
	mockPage.params.lang = lang
	mockPage.url.pathname = pathname
}

async function renderShell(
	dictionaryRepository?: IDictionaryRepository,
	{
		store,
		beforeMount,
		sync,
	}: {
		store?: ReadingStore
		beforeMount?: (provided: Services) => Promise<void> | void
		sync?: ISyncStatus
	} = {},
) {
	let services: Services | undefined
	let resolveReady!: () => void
	const ready = new Promise<void>((resolve) => {
		resolveReady = resolve
	})

	render(TestRuntime, {
		props: {
			component: AppShellHarness,
			dictionaryRepository,
			store,
			sync,
			setup: async (provided: Services) => {
				services = provided
				if (beforeMount) {
					await beforeMount(provided)
				} else {
					await provided.text.createText(spanishLanguage, {
						title: 'title',
						content: 'hola amigo',
					})
				}
				resolveReady()
			},
		},
	})
	await ready
	if (!services) throw new Error('Runtime not ready')
	return services
}

async function openLanguageDropdown(currentLanguage: string) {
	await pageTest.getByRole('button', { name: `Language: ${currentLanguage}` }).click()
	flushSync()
}

describe('AppShell', () => {
	beforeEach(() => {
		localStorage.clear()
		setPage('es', '/es/texts')
	})

	afterEach(() => {
		flushSync()
		mockGoto.mockClear()
		localStorage.clear()
		setPage('es', '/es/texts')
	})

	describe('Reader ensuring', () => {
		it('ensures the current Language Reader on mount when missing', async () => {
			const store = createReadingStoreWithSchema()
			const services = await renderShell(undefined, {
				store,
				beforeMount: () => {
					store.delRow('readers', '1:es')
				},
			})

			await expect.poll(() => services.reader.getReader(spanishLanguage)?.id).toEqual('1:es')
		})
	})

	describe('dictionary loading', () => {
		it('loads only the current Language dictionary in the background', async () => {
			const spanish = new Language({ code: 'es', name: 'Spanish' })
			const italian = new Language({ code: 'it', name: 'Italian' })
			const loadStore = vi.fn(async (language: Language) => {
				const store = createDictionaryStoreWithSchema()
				seedDictionary(
					store,
					language.code === 'it' ? createItalianDictionarySeed() : createSpanishDictionarySeed(),
				)
				return store
			})
			const dictionaryRepository = createLazyDictionaryRepository(loadStore)
			setPage('it', '/it/words')

			const services = await renderShell(dictionaryRepository)

			await expect
				.element(pageTest.getByRole('button', { name: 'Language: Italian' }))
				.toBeVisible()
			await expect.poll(() => loadStore.mock.calls.length).toBe(1)
			expect(loadStore.mock.calls[0][0].code).toEqual('it')
			await expect.poll(() => services.dictionary.getStatus(italian)).toEqual('ready')
			expect(services.dictionary.getStatus(spanish)).toEqual('idle')
		})
		it('retries the current Language Dictionary when the browser comes back online', async () => {
			const dictionaryStore = createDictionaryStoreWithSchema()
			seedDictionary(dictionaryStore, createSpanishDictionarySeed())
			let shouldFail = true
			const loadStore = vi.fn(async () => {
				if (shouldFail) throw new Error('Failed to fetch')
				return dictionaryStore
			})
			const dictionaryRepository = createLazyDictionaryRepository(loadStore)

			const services = await renderShell(dictionaryRepository)
			await expect.poll(() => services.dictionary.getStatus(spanishLanguage)).toEqual('error')

			shouldFail = false
			window.dispatchEvent(new Event('offline'))
			flushSync()
			window.dispatchEvent(new Event('online'))
			flushSync()

			await expect.poll(() => services.dictionary.getStatus(spanishLanguage)).toEqual('ready')
			expect(loadStore.mock.calls.length).toBeGreaterThanOrEqual(2)
			expect(
				services.dictionary
					.lookupTranslations(spanishLanguage, 'hola')
					.map((translation) => translation.format()),
			).toEqual(['hello (interj)', 'hi (interj)'])
		})

		it('retries the current Language Dictionary when sync connectivity returns', async () => {
			const dictionaryStore = createDictionaryStoreWithSchema()
			seedDictionary(dictionaryStore, createSpanishDictionarySeed())
			let shouldFail = true
			const loadStore = vi.fn(async () => {
				if (shouldFail) throw new Error('Failed to fetch')
				return dictionaryStore
			})
			const dictionaryRepository = createLazyDictionaryRepository(loadStore)
			const sync = createMutableSyncStatus('offline')

			const services = await renderShell(dictionaryRepository, { sync })
			await expect.poll(() => services.dictionary.getStatus(spanishLanguage)).toEqual('error')

			shouldFail = false
			sync.setStatus('syncing')
			flushSync()

			await expect.poll(() => services.dictionary.getStatus(spanishLanguage)).toEqual('ready')
			expect(
				services.dictionary
					.lookupTranslations(spanishLanguage, 'hola')
					.map((translation) => translation.format()),
			).toEqual(['hello (interj)', 'hi (interj)'])
		})
	})

	describe('word counts', () => {
		it('reads Known and Difficult counts through injected services and updates reactively', async () => {
			const services = await renderShell()

			await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 0')
			await expect
				.element(pageTest.getByTestId('difficult-words'))
				.toHaveTextContent('Difficult Words: 0')

			const words = await services.word.getWords(spanishLanguage)
			await services.word.markWordKnown(spanishLanguage, words[0].id)
			flushSync()

			await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 1')

			await services.word.markWordDifficult(spanishLanguage, words[0].id)
			flushSync()

			await expect.element(pageTest.getByTestId('known-words')).toHaveTextContent('Known Words: 0')
			await expect
				.element(pageTest.getByTestId('difficult-words'))
				.toHaveTextContent('Difficult Words: 1')
		})

		it('keeps navigation links within the current Language section', async () => {
			await renderShell()

			await expect
				.element(pageTest.getByRole('link', { name: 'Langonow' }))
				.toHaveAttribute('href', '/es/texts')
			await pageTest.getByLabelText('Menu').click()
			flushSync()
			await expect
				.element(pageTest.getByRole('link', { name: 'Texts' }))
				.toHaveAttribute('href', '/es/texts')
			await expect
				.element(pageTest.getByRole('link', { name: 'Words' }))
				.toHaveAttribute('href', '/es/words')
		})

		it('closes the menu when a navigation link is pressed', async () => {
			await renderShell()
			await pageTest.getByLabelText('Menu').click()
			flushSync()
			await expect.element(pageTest.getByLabelText('Menu')).toHaveAttribute('aria-expanded', 'true')
			const wordsLink = pageTest.getByRole('link', { name: 'Words' })
			await expect.element(wordsLink).toBeVisible()

			const element = await wordsLink.element()
			if (!(element instanceof HTMLElement)) throw new Error('Expected link element')
			element.addEventListener('click', (event) => event.preventDefault())
			element.click()
			flushSync()

			await expect
				.element(pageTest.getByLabelText('Menu'))
				.toHaveAttribute('aria-expanded', 'false')
		})
	})

	describe('sync status indicator', () => {
		it.each([
			['synced', 'Synced'],
			['syncing', 'Syncing'],
			['offline', 'Offline (saved locally)'],
			['error', 'Sync failed (saved locally)'],
		] as const)('renders %s status as %s', async (status, label) => {
			const sync = createMutableSyncStatus(status)

			await renderShell(undefined, { sync })

			await expect.element(pageTest.getByRole('status')).toHaveTextContent(label)
		})

		it('updates reactively as injected sync status changes', async () => {
			const sync = createMutableSyncStatus('syncing')

			await renderShell(undefined, { sync })
			await expect.element(pageTest.getByRole('status')).toHaveTextContent('Syncing')

			sync.setStatus('synced')
			flushSync()
			await expect.element(pageTest.getByRole('status')).toHaveTextContent('Synced')

			sync.setStatus('offline')
			flushSync()
			await expect
				.element(pageTest.getByRole('status'))
				.toHaveTextContent('Offline (saved locally)')

			sync.setStatus('error')
			flushSync()
			await expect
				.element(pageTest.getByRole('status'))
				.toHaveTextContent('Sync failed (saved locally)')
		})
	})

	describe('attribution', () => {
		it('credits Wiktionary translations under CC BY-SA 4.0 in the footer', async () => {
			await renderShell()

			await expect
				.element(pageTest.getByRole('link', { name: 'Wiktionary' }))
				.toHaveAttribute('href', 'https://en.wiktionary.org/')
			await expect
				.element(pageTest.getByRole('link', { name: 'CC BY-SA 4.0' }))
				.toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
		})
	})

	describe('Language dropdown', () => {
		it('shows the current Language and links to each supported Language', async () => {
			await renderShell()

			await expect
				.element(pageTest.getByRole('button', { name: 'Language: Spanish' }))
				.toBeVisible()
			await openLanguageDropdown('Spanish')
			await expect
				.element(pageTest.getByRole('link', { name: 'Spanish', exact: true }))
				.toHaveAttribute('href', '/es/texts')
			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/texts')
		})

		it('stores the selected Language and navigates to its target', async () => {
			await renderShell()
			await openLanguageDropdown('Spanish')

			await pageTest.getByRole('link', { name: 'Italian', exact: true }).click()
			flushSync()

			expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('it')
			expect(mockGoto).toHaveBeenCalledWith('/it/texts')
		})

		it('preserves the Add Text section when switching Languages', async () => {
			setPage('es', '/es/texts/add')
			await renderShell()
			await openLanguageDropdown('Spanish')

			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/texts/add')

			await pageTest.getByRole('link', { name: 'Italian', exact: true }).click()
			flushSync()

			expect(mockGoto).toHaveBeenCalledWith('/it/texts/add')
		})

		it('preserves the Words section when switching Languages', async () => {
			setPage('es', '/es/words')
			await renderShell()
			await openLanguageDropdown('Spanish')

			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/words')

			await pageTest.getByRole('link', { name: 'Italian', exact: true }).click()
			flushSync()

			expect(mockGoto).toHaveBeenCalledWith('/it/words')
		})

		it('sends Readers from a Text detail page to the target Language texts list', async () => {
			setPage('es', '/es/texts/text-1')
			await renderShell()
			await openLanguageDropdown('Spanish')

			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/texts')
			await expect
				.element(pageTest.getByRole('link', { name: 'Spanish', exact: true }))
				.toHaveAttribute('href', '/es/texts/text-1')
		})

		it('sends Readers from a completed Text page to the target Language texts list', async () => {
			setPage('es', '/es/texts/text-1/completed')
			await renderShell()
			await openLanguageDropdown('Spanish')

			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/texts')
			await expect
				.element(pageTest.getByRole('link', { name: 'Spanish', exact: true }))
				.toHaveAttribute('href', '/es/texts/text-1/completed')
		})

		it('keeps the same target when selecting the current Language', async () => {
			setPage('es', '/es/texts/add')
			await renderShell()
			await openLanguageDropdown('Spanish')

			await pageTest.getByRole('link', { name: 'Spanish', exact: true }).click()
			flushSync()

			expect(mockGoto).toHaveBeenCalledWith('/es/texts/add')
			expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('es')
		})

		it('shows Italian as the current Language and switches back to Spanish', async () => {
			setPage('it', '/it/words')
			await renderShell()

			await openLanguageDropdown('Italian')
			await expect
				.element(pageTest.getByRole('link', { name: 'Spanish', exact: true }))
				.toHaveAttribute('href', '/es/words')
			await expect
				.element(pageTest.getByRole('link', { name: 'Italian', exact: true }))
				.toHaveAttribute('href', '/it/words')

			await pageTest.getByRole('link', { name: 'Spanish', exact: true }).click()
			flushSync()

			expect(localStorage.getItem(LANGUAGE_PREFERENCE_KEY)).toBe('es')
			expect(mockGoto).toHaveBeenCalledWith('/es/words')
		})

		it('restores the remembered Language on a reloaded Language route', async () => {
			localStorage.setItem(LANGUAGE_PREFERENCE_KEY, 'it')
			setPage('it', '/it/texts')
			await renderShell()

			await expect
				.element(pageTest.getByRole('button', { name: 'Language: Italian' }))
				.toBeVisible()
			await openLanguageDropdown('Italian')
			await expect
				.element(pageTest.getByRole('link', { name: 'Spanish', exact: true }))
				.toHaveAttribute('href', '/es/texts')
		})
	})
})
