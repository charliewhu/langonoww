import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import ReactiveReaderProbe from '#lib/test-utils/ReactiveReaderProbe.svelte'
import { createStoreWithSchema, seedDefaults } from '#lib/adapters/db'
import { TinybaseRepository } from '#lib/adapters/repository'
import { createReactiveReadingTables } from '#lib/adapters/tinybase'
import { createUow } from '#lib/adapters/uow'
import { appReadingDefaults } from '#lib/composition/defaults'
import type { Services } from '#lib/services'
import * as domain from '#lib/domain'

function renderRuntime() {
	const store = createStoreWithSchema()
	seedDefaults(store, appReadingDefaults())
	const readers = new TinybaseRepository(store, createReactiveReadingTables(store))
	const uow = createUow({ store, readers })
	return { store, uow }
}

describe('TinybaseRepository reactive read path', () => {
	it('reads rows through the reactive reading tables', () => {
		const { uow } = renderRuntime()

		const reader = domain.Reader.create({
			user: domain.User.reconstitute({ id: '1' }),
			language: new domain.Language({ code: 'es', name: 'Spanish' }),
		})
		reader.addText({ title: 'Reactive', content: 'hello world' })
		uow.readers.save(reader)

		const loaded = uow.readers.get('1:es')
		if (!loaded) throw new Error('Reader not loaded')

		expect(loaded.texts).toHaveLength(1)
		expect(loaded.texts[0].title).toBe('Reactive')
		expect(loaded.words.map((word) => word.name)).toEqual(['hello', 'world'])

		loaded.words[0].markAsKnown()
		uow.readers.save(loaded)

		const updated = uow.readers.get('1:es')
		if (!updated) throw new Error('Reader not loaded')
		expect(updated.words[0].status).toBe('known')
	})

	it('reads updates made directly to the store through the reactive reading tables', () => {
		const { store, uow } = renderRuntime()

		store.setRow('words', 'w1', { reader: '1:es', name: 'hello', status: 'known' })
		store.setRow('texts', 't1', { reader: '1:es', title: 'Direct', content: 'hello' })
		store.setRow('text_words', 'tw1', {
			text: 't1',
			word: 'w1',
			name: 'hello',
			order: 0,
		})

		const loaded = uow.readers.get('1:es')
		if (!loaded) throw new Error('Reader not loaded')

		expect(loaded.texts[0].title).toBe('Direct')
		expect(loaded.words[0].status).toBe('known')
	})

	it('updates Svelte consumers when committed Word status changes', async () => {
		let services: Services | undefined
		let resolveReady!: () => void
		const ready = new Promise<void>((resolve) => {
			resolveReady = resolve
		})

		render(TestRuntime, {
			props: {
				component: ReactiveReaderProbe,
				setup: async (provided: Services) => {
					services = provided
					await provided.text.createText('1:es', {
						title: 'Reactive',
						content: 'hola',
					})
					resolveReady()
				},
			},
		})
		await ready
		if (!services) throw new Error('Runtime not ready')

		await expect.element(page.getByTestId('word-status')).toHaveTextContent('hola: unknown')

		const [word] = await services.word.getWords('1:es')
		await services.word.markWordKnown('1:es', word.id)
		flushSync()

		await expect.element(page.getByTestId('word-status')).toHaveTextContent('hola: known')
	})
})
