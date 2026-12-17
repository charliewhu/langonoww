import { describe, it, expect } from 'vitest'
import {
	createStoreWithSchema,
	migrateLegacyData,
	seedDefaults,
	type TinybaseStore,
} from '#lib/adapters/db'

const title = 'title'
const content = 'This: example'

function createLegacyStore() {
	const store = createStoreWithSchema()
	store.setRow('readers', '0', { id: '1' })
	store.setRow('texts', 'legacy-text', {
		reader: '1',
		title: 'legacy title',
		content: 'legacy content hola amigo hola',
		firstCompletedAt: 100,
		lastCompletedAt: 200,
		completionCount: 2,
		lastNewlyKnownWordIds: JSON.stringify(['legacy-amigo']),
	})
	store.setRow('words', 'legacy-hola', {
		reader: '1',
		name: 'hola',
		status: 'known',
		seen: 4,
	})
	store.setRow('words', 'legacy-amigo', {
		reader: '1',
		name: 'amigo',
		status: 'difficult',
		seen: 3,
	})
	store.setRow('text_words', 'legacy-tw-1', {
		text: 'legacy-text',
		word: 'legacy-hola',
		name: 'hola',
		order: 0,
	})
	store.setRow('text_words', 'legacy-tw-2', {
		text: 'legacy-text',
		word: 'legacy-amigo',
		name: 'amigo',
		order: 1,
	})
	return store
}

function snapshotTables(store: TinybaseStore) {
	return {
		users: store.getTable('users'),
		languages: store.getTable('languages'),
		readers: store.getTable('readers'),
		texts: store.getTable('texts'),
		text_words: store.getTable('text_words'),
		words: store.getTable('words'),
	}
}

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

describe('seedDefaults', () => {
	it('seeds the single User, Spanish Language, and default Spanish Reader', () => {
		const store = createStoreWithSchema()

		seedDefaults(store)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({ es: { code: 'es', name: 'Spanish' } })
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})

	it('is idempotent and does not overwrite existing data', () => {
		const store = createStoreWithSchema()
		seedDefaults(store)
		store.setRow('texts', 'existing', {
			reader: '1:es',
			title,
			content,
			completionCount: 0,
		})

		seedDefaults(store)

		expect(store.getRow('texts', 'existing')).toEqual({
			reader: '1:es',
			title,
			content,
			completionCount: 0,
		})
		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})
})

describe('migrateLegacyData', () => {
	it('moves language-less Texts and Words into the Spanish Reader preserving all data', () => {
		const store = createLegacyStore()

		migrateLegacyData(store)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({ es: { code: 'es', name: 'Spanish' } })
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
		expect(store.getRow('texts', 'legacy-text')).toEqual({
			reader: '1:es',
			title: 'legacy title',
			content: 'legacy content hola amigo hola',
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
			lastNewlyKnownWordIds: JSON.stringify(['legacy-amigo']),
		})
		expect(store.getTable('words')).toEqual({
			'legacy-hola': { reader: '1:es', name: 'hola', status: 'known', seen: 4 },
			'legacy-amigo': { reader: '1:es', name: 'amigo', status: 'difficult', seen: 3 },
		})
		expect(store.getTable('text_words')).toEqual({
			'legacy-tw-1': { text: 'legacy-text', word: 'legacy-hola', name: 'hola', order: 0 },
			'legacy-tw-2': { text: 'legacy-text', word: 'legacy-amigo', name: 'amigo', order: 1 },
		})
	})

	it('is idempotent', () => {
		const store = createLegacyStore()

		migrateLegacyData(store)
		const afterFirstRun = snapshotTables(store)
		migrateLegacyData(store)

		expect(snapshotTables(store)).toEqual(afterFirstRun)
	})

	it('leaves data already scoped to another Reader untouched', () => {
		const store = createStoreWithSchema()
		store.setRow('languages', 'fr', { code: 'fr', name: 'French' })
		store.setRow('readers', '1:fr', { id: '1:fr', user: '1', language: 'fr' })
		store.setRow('texts', 'fr-text', {
			reader: '1:fr',
			title: 'titre',
			content: 'bonjour',
			completionCount: 0,
		})
		store.setRow('words', 'fr-word', {
			reader: '1:fr',
			name: 'bonjour',
			status: 'known',
			seen: 0,
		})

		migrateLegacyData(store)

		expect(store.getRow('readers', '1:fr')).toEqual({
			id: '1:fr',
			user: '1',
			language: 'fr',
		})
		expect(store.getRow('texts', 'fr-text')).toEqual({
			reader: '1:fr',
			title: 'titre',
			content: 'bonjour',
			completionCount: 0,
		})
		expect(store.getRow('words', 'fr-word')).toEqual({
			reader: '1:fr',
			name: 'bonjour',
			status: 'known',
			seen: 0,
		})
		expect(store.getRow('readers', '1:es')).toEqual({
			id: '1:es',
			user: '1',
			language: 'es',
		})
	})
})
