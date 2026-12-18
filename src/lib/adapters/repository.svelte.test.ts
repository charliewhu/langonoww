import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { flushSync } from 'svelte'
import TestRuntime from '#lib/test-utils/TestRuntime.svelte'
import { createStoreWithSchema } from '#lib/adapters/db'
import type { IUnitOfWork } from '#lib/services'
import * as domain from '#lib/domain'

function renderRuntime() {
	const store = createStoreWithSchema()
	let uow: IUnitOfWork | undefined
	render(TestRuntime, {
		props: {
			store,
			setup: (provided) => {
				uow = provided
			},
		},
	})
	flushSync()
	if (!uow) throw new Error('Runtime not ready')

	return { store, uow }
}

describe('TinybaseRepository reactive read path', () => {
	it('reads rows through the native reactive tables handle', () => {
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

	it('reads updates made directly to the store through the handle', () => {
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
})
