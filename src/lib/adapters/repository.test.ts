import { describe, it, expect, beforeEach } from 'vitest'
import { createStoreWithSchema, seedDefaultReader, type TinybaseStore } from '#lib/adapters/db'
import { TinybaseRepository } from './repository'
import { createTestTablesHandle } from '#lib/test-utils/uow'
import * as domain from '#lib/domain'

const readerId = '1'
const title = 'Test Title'
const content = 'Hello world'

function createDomainObjects() {
	const r = domain.Reader.create(readerId)
	r.addText({ title, content })

	return r
}

function addDbObjects(store: TinybaseStore) {
	const r = createDomainObjects()

	r.texts.map((t) => {
		store.setRow('texts', t.id, { reader: readerId, title: t.title, content: t.content })
		t.words.map((tw) => {
			if (tw.word) {
				store.setRow('words', tw.word.id, {
					reader: readerId,
					name: tw.word.name,
					status: tw.word.status,
				})
			}
			store.setRow('text_words', tw.id, {
				text: t.id,
				word: tw.word ? tw.word!.id : tw.word,
				name: tw.name,
				order: tw.order,
			})
		})
	})

	return r
}

describe('TinybaseRepository', () => {
	let store: TinybaseStore
	let repo: TinybaseRepository

	beforeEach(() => {
		store = createStoreWithSchema()
		seedDefaultReader(store)
		repo = new TinybaseRepository(store, createTestTablesHandle(store))
	})

	it('loads database rows and returns domain objects with correct structure', () => {
		const r = addDbObjects(store)

		// Load and construct domain objects
		const reader = repo.get(readerId)

		// Assert Texts are constructed
		expect(reader.texts).toHaveLength(1)
		const text = reader.texts[0]
		expect(text).toBeInstanceOf(domain.Text)
		expect(text.title).toBe(title)
		expect(text.content).toBe(content)

		// Assert Words are constructed
		expect(reader.words).toHaveLength(r.words.length)
		const word = reader.words[0]
		expect(word).toBeInstanceOf(domain.Word)
		expect(word.name).toBe('hello')
		expect(word.status).toBe('unknown')
	})

	it('saves domain objects to database', async () => {
		const r = createDomainObjects()

		repo.save(r)

		const texts = store.getTable('texts')
		const row = Object.values(texts)[0]
		expect(row.title).toBe(r.texts[0].title)
		expect(row.content).toBe(r.texts[0].content)

		const words = store.getTable('words')
		const rows = Object.values(words)
		expect(rows.length).toEqual(2)
		expect(rows[0].name).toBe(content.split(' ')[0].toLowerCase())
	})

	it('can update db objects', async () => {
		// save to repo
		let r = createDomainObjects()
		repo.save(r)

		// load from repo
		r = repo.get(r.id)

		// make changes
		r.words[0].markAsKnown()

		// save to repo
		repo.save(r)

		// assert db object updated
		expect(Object.values(store.getTable('words'))[0].status).toEqual('known')
		// assert correct number of db rows
		expect(Object.values(store.getTable('words')).length).toEqual(2)
	})

	it('round-trips domain objects through the store', () => {
		const r = createDomainObjects()
		r.words[1].markAsDifficult()
		repo.save(r)

		const loaded = repo.get(readerId)

		expect(loaded.id).toEqual(r.id)
		expect(loaded.texts).toHaveLength(1)
		expect(loaded.texts[0].id).toEqual(r.texts[0].id)
		expect(loaded.texts[0].title).toEqual(r.texts[0].title)
		expect(loaded.texts[0].content).toEqual(r.texts[0].content)
		expect(loaded.texts[0].words.map((w) => ({ id: w.id, name: w.name, order: w.order }))).toEqual(
			r.texts[0].words.map((w) => ({ id: w.id, name: w.name, order: w.order })),
		)
		expect(loaded.words.map((w) => ({ id: w.id, name: w.name, status: w.status }))).toEqual(
			r.words.map((w) => ({ id: w.id, name: w.name, status: w.status })),
		)
		expect(loaded.texts[0].words[0].word).toBe(loaded.words[0])
	})

	it('derives content kinds from persisted rows', () => {
		const r = domain.Reader.create(readerId)
		r.addText({ title, content: 'Hello,\nworld!' })
		repo.save(r)

		const loaded = repo.get(readerId)

		expect(loaded.texts[0].words.map((w) => [w.name, w.kind])).toEqual([
			['Hello', 'word'],
			[',', 'punctuation'],
			['\n', 'newline'],
			['world', 'word'],
			['!', 'punctuation'],
		])
	})

	it('throws on invalid persisted rows', () => {
		store.setRow('texts', 'bad', { reader: readerId, title: '', content })

		expect(() => repo.get(readerId)).toThrow()
	})

	it('round-trips seen counts through the store', () => {
		const r = domain.Reader.create(readerId)
		const text = r.addText({ title, content: 'hola amigo hola, hola!' })
		const hola = r.words.find((w) => w.name === 'hola')!
		const amigo = r.words.find((w) => w.name === 'amigo')!
		hola.markAsKnown()
		amigo.markAsDifficult()
		text.complete()

		repo.save(r)
		const loaded = repo.get(readerId)

		expect(loaded.words.map((w) => [w.name, w.seenCount])).toEqual([
			['hola', 4],
			['amigo', 2],
		])
		expect(Object.values(store.getTable('words')).map((row) => row.seen)).toEqual([4, 2])
	})

	it('reconstitutes legacy words without a seen count as zero', () => {
		addDbObjects(store)
		const words = store.getTable('words')
		const legacyId = Object.keys(words)[0]
		store.setRow('words', legacyId, {
			reader: readerId,
			name: words[legacyId].name,
			status: words[legacyId].status,
		})

		const loaded = repo.get(readerId)

		expect(loaded.words.find((w) => w.id === legacyId)!.seenCount).toEqual(0)
	})

	it('round-trips completion state through the store', () => {
		const r = domain.Reader.create(readerId)
		const text = r.addText({ title, content: 'hola hola' })
		text.complete()
		r.words[0].markAsDifficult()

		repo.save(r)
		const loaded = repo.get(readerId)
		const loadedText = loaded.texts[0]

		expect(loadedText.completed).toEqual(true)
		expect(loadedText.completionCount).toEqual(1)
		expect(loadedText.firstCompletedAt).toEqual(text.firstCompletedAt)
		expect(loadedText.lastCompletedAt).toEqual(text.lastCompletedAt)
		expect(loadedText.firstCompletedAt).toEqual(expect.any(Number))
		expect(loadedText.lastCompletedAt).toEqual(expect.any(Number))
		expect(loaded.words[0].status).toEqual('difficult')
		expect(loaded.words[0].seenCount).toEqual(2)

		const row = store.getRow('texts', text.id)
		expect(row.firstCompletedAt).toEqual(text.firstCompletedAt)
		expect(row.lastCompletedAt).toEqual(text.lastCompletedAt)
		expect(row.completionCount).toEqual(1)
	})

	it('reconstitutes legacy texts without completion data as never completed', () => {
		addDbObjects(store)

		const loaded = repo.get(readerId)
		const legacy = loaded.texts[0]

		expect(legacy.completed).toEqual(false)
		expect(legacy.completionCount).toEqual(0)
		expect(legacy.firstCompletedAt).toBeUndefined()
		expect(legacy.lastCompletedAt).toBeUndefined()
		expect(legacy.lastNewlyKnownWordIds).toEqual([])
		expect(legacy.lastCompletionOutcome.newlyKnownWords).toEqual([])
	})

	it('round-trips the most recent completion outcome through the store', () => {
		const r = domain.Reader.create(readerId)
		const text = r.addText({ title, content: 'uno dos dos tres, tres tres!' })
		const word = (name: string) => r.words.find((w) => w.name === name)!
		word('uno').markAsKnown()
		word('dos').markAsDifficult()

		text.complete()
		repo.save(r)
		const loaded = repo.get(readerId)
		const loadedText = loaded.texts[0]
		const outcome = loadedText.lastCompletionOutcome

		expect(loadedText.lastNewlyKnownWordIds).toEqual(text.lastNewlyKnownWordIds)
		expect(outcome.newlyKnownCount).toEqual(1)
		expect(outcome.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(outcome.remainingDifficultCount).toEqual(1)
		expect(outcome.unfamiliarPercentage).toEqual(33)
	})

	it('throws when reader does not exist', () => {
		expect(() => repo.get('missing')).toThrow('No reader')
	})
})
