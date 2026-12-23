import { describe, it, expect, beforeEach } from 'vitest'
import {
	createReadingStoreWithSchema,
	seedDefaults,
	type ReadingStore,
} from '#lib/adapters/reading/schema'
import { createReactiveReadingTables } from '#lib/adapters/reading/reactiveTables'
import { testReadingDefaults } from '#lib/test-utils/uow'
import { createReaderRepository } from '../readerRepository'
import * as domain from '#lib/domain'

const readerId = '1:es'
const title = 'Test Title'
const content = 'Hello world'
const spanishLanguage = new domain.Language({ code: 'es', name: 'Spanish' })

function createReader() {
	return domain.Reader.create({
		user: domain.User.reconstitute({ id: '1' }),
		language: spanishLanguage,
	})
}

interface SeedReaderOptions {
	userId?: string
	language?: domain.Language
	title?: string
	content?: string
	textCells?: {
		firstCompletedAt?: number
		lastCompletedAt?: number
		completionCount?: number
		lastNewlyKnownWordIds?: string
	}
	wordCells?: {
		status?: string
		seen?: number
	}
}

function seedRawReader(
	store: ReadingStore,
	{
		userId = '1',
		language = spanishLanguage,
		title: textTitle = title,
		content: textContent = content,
		textCells = {},
		wordCells = {},
	}: SeedReaderOptions = {},
) {
	const id = `${userId}:${language.code}`
	const textId = `${id}:text`
	const wordId = `${id}:word`
	const textWordId = `${id}:tw`
	store.setRow('users', userId, { id: userId })
	store.setRow('languages', language.code, { code: language.code, name: language.name })
	store.setRow('readers', id, { id, user: userId, language: language.code })
	store.setRow('texts', textId, {
		reader: id,
		title: textTitle,
		content: textContent,
		completionCount: 0,
		lastNewlyKnownWordIds: '[]',
		...textCells,
	})
	store.setRow('words', wordId, {
		reader: id,
		name: 'hello',
		status: 'unknown',
		seen: 0,
		...wordCells,
	})
	store.setRow('text_words', textWordId, {
		text: textId,
		word: wordId,
		name: 'hello',
		order: 0,
	})
	return { readerId: id, textId, wordId, textWordId }
}

describe('TinybaseRepository', () => {
	let store: ReadingStore
	let repo: ReturnType<typeof createReaderRepository>

	beforeEach(() => {
		store = createReadingStoreWithSchema()
		seedDefaults(store, testReadingDefaults)
		repo = createReaderRepository(store)
	})

	it('saves normalized rows and reconstitutes the Reader aggregate', () => {
		const r = createReader()
		r.addText({ title, content: 'Hello,\nworld!' })

		repo.save(r)

		expect(store.getTable('users')).toEqual({ '1': { id: '1' } })
		expect(store.getTable('languages')).toEqual({
			es: { code: 'es', name: 'Spanish' },
			it: { code: 'it', name: 'Italian' },
		})
		expect(store.getTable('readers')).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
			'1:it': { id: '1:it', user: '1', language: 'it' },
		})
		expect(store.getRow('texts', r.texts[0].id)).toEqual({
			reader: readerId,
			title,
			content: 'Hello,\nworld!',
			completionCount: 0,
			lastNewlyKnownWordIds: '[]',
		})
		expect(Object.values(store.getTable('words')).map((row) => row.name)).toEqual([
			'hello',
			'world',
		])
		expect(Object.values(store.getTable('text_words')).map((row) => row.order)).toEqual([
			0, 1, 2, 3, 4,
		])

		const reader = repo.get(readerId)!

		expect(reader).toBeInstanceOf(domain.Reader)
		expect(reader.texts).toHaveLength(1)
		const text = reader.texts[0]
		expect(text).toBeInstanceOf(domain.Text)
		expect(text.title).toEqual(title)
		expect(text.content).toEqual('Hello,\nworld!')
		expect(text.words.map((word) => [word.name, word.order, word.kind])).toEqual([
			['Hello', 0, 'word'],
			[',', 1, 'punctuation'],
			['\n', 2, 'newline'],
			['world', 3, 'word'],
			['!', 4, 'punctuation'],
		])
		expect(text.words[0].word).toBe(reader.words[0])
		expect(text.words[1].word).toBeUndefined()
		expect(reader.words).toHaveLength(2)
		expect(reader.words.every((word) => word instanceof domain.Word)).toEqual(true)
		expect(reader.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hello', 'unknown', 0],
			['world', 'unknown', 0],
		])
	})

	const persistedFieldCases = [
		{
			name: 'Text completion fields',
			textCells: { firstCompletedAt: 100, lastCompletedAt: 200, completionCount: 2 },
			read: (reader: domain.Reader) => {
				const text = reader.texts[0]
				return {
					firstCompletedAt: text.firstCompletedAt,
					lastCompletedAt: text.lastCompletedAt,
					completionCount: text.completionCount,
				}
			},
			expected: { firstCompletedAt: 100, lastCompletedAt: 200, completionCount: 2 },
		},
		{
			name: 'most recent newly known Word ids',
			textCells: { lastNewlyKnownWordIds: JSON.stringify(['1:es:word']) },
			read: (reader: domain.Reader) => reader.texts[0].lastNewlyKnownWordIds,
			expected: ['1:es:word'],
		},
		{
			name: 'Word status and Seen count',
			wordCells: { status: 'difficult', seen: 5 },
			read: (reader: domain.Reader) => {
				const word = reader.words[0]
				return { status: word.status, seenCount: word.seenCount }
			},
			expected: { status: 'difficult', seenCount: 5 },
		},
	]

	it.each(persistedFieldCases)('round-trips $name through persisted rows', (fieldCase) => {
		const { textId, wordId } = seedRawReader(store, fieldCase)
		const textRow = store.getRow('texts', textId)
		const wordRow = store.getRow('words', wordId)

		const loaded = repo.get(readerId)!
		expect(fieldCase.read(loaded)).toEqual(fieldCase.expected)

		repo.save(loaded)

		expect(fieldCase.read(repo.get(readerId)!)).toEqual(fieldCase.expected)
		expect(store.getRow('texts', textId)).toEqual(textRow)
		expect(store.getRow('words', wordId)).toEqual(wordRow)
		expect(store.getRowIds('texts')).toEqual([textId])
		expect(store.getRowIds('words')).toEqual([wordId])
	})

	it.each([
		[
			'blank Text title',
			(store: ReadingStore) => {
				const { textId } = seedRawReader(store)
				store.setCell('texts', textId, 'title', '')
			},
			/text title/,
		],
		[
			'missing Reader user',
			(store: ReadingStore) => {
				const { readerId } = seedRawReader(store)
				store.setCell('readers', readerId, 'user', '')
			},
			/Invalid reader user/,
		],
		[
			'missing Language row',
			(store: ReadingStore) => {
				seedRawReader(store)
				store.delRow('languages', 'es')
			},
			/Invalid reader language/,
		],
		[
			'invalid Word status',
			(store: ReadingStore) => {
				const { wordId } = seedRawReader(store)
				store.setCell('words', wordId, 'status', 'bogus')
			},
			/Invalid word status/,
		],
		[
			'missing referenced Word',
			(store: ReadingStore) => {
				const { wordId } = seedRawReader(store)
				store.delRow('words', wordId)
			},
			/Word not found/,
		],
	])('rejects persisted rows with %s', (_name, corruptStore, error) => {
		corruptStore(store)

		expect(() => repo.get(readerId)).toThrow(error)
	})

	it('scopes Texts and Words to the requested Reader', () => {
		const french = new domain.Language({ code: 'fr', name: 'French' })
		seedRawReader(store, {
			title: 'es',
			content: 'hola',
			textCells: { lastNewlyKnownWordIds: '[]' },
			wordCells: { status: 'known', seen: 3 },
		})
		seedRawReader(store, {
			language: french,
			title: 'fr',
			content: 'hola',
			textCells: { lastNewlyKnownWordIds: '[]' },
			wordCells: { status: 'difficult', seen: 1 },
		})

		const loadedSpanish = repo.get('1:es')!
		const loadedFrench = repo.get('1:fr')!

		expect(loadedSpanish.user.id).toEqual('1')
		expect(loadedSpanish.language.code).toEqual('es')
		expect(loadedSpanish.texts.map((text) => text.title)).toEqual(['es'])
		expect(loadedSpanish.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hello', 'known', 3],
		])

		expect(loadedFrench.user.id).toEqual('1')
		expect(loadedFrench.language.code).toEqual('fr')
		expect(loadedFrench.texts.map((text) => text.title)).toEqual(['fr'])
		expect(loadedFrench.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hello', 'difficult', 1],
		])
	})

	it('reconstructs the Reader Language from its persisted languages row', () => {
		const { readerId: id } = seedRawReader(store)
		store.setRow('languages', 'es', { code: 'es', name: 'Español' })

		expect(repo.get(id)!.language.name).toEqual('Español')
	})

	it('reads updates made directly to the store through the reactive reading tables', () => {
		const readers = createReaderRepository(store, createReactiveReadingTables(store))

		store.setRow('words', 'w1', { reader: '1:es', name: 'hello', status: 'known' })
		store.setRow('texts', 't1', { reader: '1:es', title: 'Direct', content: 'hello' })
		store.setRow('text_words', 'tw1', {
			text: 't1',
			word: 'w1',
			name: 'hello',
			order: 0,
		})

		const loaded = readers.get('1:es')!

		expect(loaded.texts[0].title).toEqual('Direct')
		expect(loaded.words[0].status).toEqual('known')
	})

	it('returns undefined when the Reader does not exist', () => {
		expect(repo.get('missing')).toBeUndefined()
	})
})
