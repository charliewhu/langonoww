import { describe, it, expect, beforeEach } from 'vitest'
import * as db from '#lib/adapters/db'

const { store } = db

const title = 'title'
const content = 'This: example'

describe('database', () => {
	beforeEach(() => {})

	it('can add texts', async () => {
		expect(store.getRowCount('texts')).toEqual(0)
		store.addRow('texts', { title, content })

		expect(store.getRowCount('texts')).toEqual(1)
	})

	it('can add words', async () => {
		expect(store.getRowCount('words')).toEqual(0)

		store.addRow('words', { name: 'word' })
		expect(store.getRowCount('words')).toEqual(1)
	})

	it('does not expose legacy manual persistence helpers', () => {
		expect('initDb' in db).toBe(false)
		expect('waitForDb' in db).toBe(false)
		expect('flushDb' in db).toBe(false)
	})
})
