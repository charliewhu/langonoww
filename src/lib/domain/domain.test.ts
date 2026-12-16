import { describe, it, expect } from 'vitest'
import * as domain from '#lib/domain'

describe('Reader', () => {
	it('can find or create word', async () => {
		const reader = domain.Reader.create()
		// @ts-expect-error testing private method
		const word = reader.findOrCreateWord('hello')

		expect(word).toBeDefined()
		expect(word!.name).toEqual('hello')
		expect(word!.status).toEqual('unknown')
	})

	it('doesnt create fake word', async () => {
		const reader = domain.Reader.create()
		// @ts-expect-error testing private method
		const word = reader.findOrCreateWord(' ')

		expect(word).not.toBeDefined()
	})

	it('rejects invalid persisted state', () => {
		expect(() =>
			domain.Reader.reconstitute({
				id: '',
				texts: [],
				words: [],
			}),
		).toThrow()
	})

	it('reconstitutes valid state', () => {
		const reader = domain.Reader.reconstitute({ id: '1', texts: [], words: [] })

		expect(reader.id).toEqual('1')
		expect(reader.texts).toEqual([])
		expect(reader.words).toEqual([])
	})
})

describe('Word', () => {
	it('creates an unknown word with a generated id', () => {
		const word = domain.Word.create({ name: 'Hello' })

		expect(word.id).toBeTruthy()
		expect(word.name).toEqual('hello')
		expect(word.status).toEqual('unknown')
	})

	it('changes status through domain methods', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsKnown()
		expect(word.status).toEqual('known')

		word.markAsDifficult()
		expect(word.status).toEqual('difficult')

		word.markAsUnknown()
		expect(word.status).toEqual('unknown')
	})

	it('mark methods are idempotent no-ops', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsKnown()
		word.markAsKnown()
		expect(word.status).toEqual('known')

		word.markAsDifficult()
		word.markAsDifficult()
		expect(word.status).toEqual('difficult')

		word.markAsUnknown()
		word.markAsUnknown()
		expect(word.status).toEqual('unknown')
	})

	it('reconstitutes persisted status', () => {
		const word = domain.Word.reconstitute({ id: 'w1', name: 'hello', status: 'known' })

		expect(word.id).toEqual('w1')
		expect(word.status).toEqual('known')
	})

	it('rejects invalid persisted state', () => {
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Word.reconstitute({ id: 'w1', name: 'hello', status: 'invalid' }),
		).toThrow()
		expect(() =>
			domain.Word.reconstitute({
				id: '',
				name: 'hello',
				status: 'unknown',
			}),
		).toThrow()
		expect(() =>
			domain.Word.reconstitute({
				id: 'w1',
				name: '',
				status: 'unknown',
			}),
		).toThrow()
	})
})

describe('Text', () => {
	it('reconstitutes valid state', () => {
		const textWord = domain.TextWord.reconstitute({ id: 'tw1', name: 'hi', order: 0 })
		const text = domain.Text.reconstitute({
			id: 't1',
			title: 'title',
			content: 'hi',
			words: [textWord],
		})

		expect(text.words).toHaveLength(1)
		expect(text.words[0]).toBe(textWord)
	})

	it('rejects invalid persisted state', () => {
		expect(() =>
			domain.Text.reconstitute({ id: 't1', title: 'title', content: 'hi', words: [] }),
		).not.toThrow()
		expect(() =>
			domain.Text.reconstitute({ id: '', title: 'title', content: 'hi', words: [] }),
		).toThrow()
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Text.reconstitute({ id: 't1', title: undefined, content: 'hi', words: [] }),
		).toThrow()
	})

	it('counts unfamiliar word occurrences and rounds the percentage', () => {
		const reader = domain.Reader.create('1')
		const text = reader.addText({ title: 'title', content: 'Hello, hello world! The cat' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		word('hello').markAsKnown()
		word('world').markAsDifficult()
		word('the').markAsKnown()

		// Word occurrences: hello (known) x2, world (difficult), the (known), cat (unknown)
		expect(text.unfamiliarCount).toEqual(2)
		expect(text.unfamiliarPercentage).toEqual(40)
	})

	it('has zero unfamiliar words and percentage for a text with no words', () => {
		const reader = domain.Reader.create('1')
		const text = reader.addText({ title: 'title', content: '...!?' })

		expect(text.unfamiliarCount).toEqual(0)
		expect(text.unfamiliarPercentage).toEqual(0)
	})

	it('rounds unfamiliar percentage to the nearest whole percent', () => {
		const reader = domain.Reader.create('1')
		const text = reader.addText({ title: 'title', content: 'one two three' })

		reader.words.find((w) => w.name === 'one')!.markAsKnown()
		reader.words.find((w) => w.name === 'two')!.markAsKnown()

		expect(text.unfamiliarCount).toEqual(1)
		expect(text.unfamiliarPercentage).toEqual(33)
	})
})

describe('TextWord', () => {
	it('rejects invalid persisted state', () => {
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.TextWord.reconstitute({ id: 'tw1', name: 'hi', order: 'nope' }),
		).toThrow()
		expect(() => domain.TextWord.reconstitute({ id: '', name: 'hi', order: 0 })).toThrow()
	})

	it('derives kind on create and reconstitute', () => {
		const word = domain.Word.create({ name: 'hello' })

		expect(domain.TextWord.create({ name: 'hello', order: 0, word }).kind).toEqual('word')
		expect(domain.TextWord.create({ name: ' ', order: 1 }).kind).toEqual('whitespace')
		expect(domain.TextWord.create({ name: '\n', order: 2 }).kind).toEqual('newline')
		expect(domain.TextWord.create({ name: ',', order: 3 }).kind).toEqual('punctuation')
		expect(domain.TextWord.reconstitute({ id: 'tw1', name: '!', order: 4 }).kind).toEqual(
			'punctuation',
		)
	})
})

describe('tokenize', () => {
	it('returns typed tokens for words, whitespace, newline and punctuation', () => {
		expect(domain.tokenize('Hello, world!\nNext')).toEqual([
			{ kind: 'word', value: 'Hello' },
			{ kind: 'punctuation', value: ',' },
			{ kind: 'whitespace', value: ' ' },
			{ kind: 'word', value: 'world' },
			{ kind: 'punctuation', value: '!' },
			{ kind: 'newline', value: '\n' },
			{ kind: 'word', value: 'Next' },
		])
	})
})
