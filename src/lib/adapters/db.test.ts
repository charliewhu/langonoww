import { describe, it, expect } from 'vitest'
import { createStoreWithSchema } from '#lib/adapters/db'

const title = 'title'
const content = 'This: example'

describe('database', () => {
	it('can add texts', async () => {
		const store = createStoreWithSchema()
		expect(store.getRowCount('texts')).toEqual(0)
		store.addRow('texts', { title, content })

		expect(store.getRowCount('texts')).toEqual(1)
	})

	it('can add words', async () => {
		const store = createStoreWithSchema()
		expect(store.getRowCount('words')).toEqual(0)

		store.addRow('words', { name: 'word' })
		expect(store.getRowCount('words')).toEqual(1)
	})
})
