import { describe, it, expect, vi } from 'vitest'
import * as domain from '#lib/domain'

describe('User', () => {
	it('creates and reconstitutes a User', () => {
		const created = domain.User.create()
		expect(created.id).toBeTruthy()

		const seeded = domain.User.reconstitute({ id: '1' })
		expect(seeded.id).toEqual('1')
	})

	it('rejects an invalid User id', () => {
		expect(() => domain.User.reconstitute({ id: '' })).toThrow()
	})
})

describe('Language', () => {
	it('exposes the seeded Spanish catalog entry', () => {
		expect(
			domain.Language.catalog().map((language) => ({
				code: language.code,
				name: language.name,
			})),
		).toEqual([{ code: 'es', name: 'Spanish' }])
		expect(domain.Language.find('es')?.name).toEqual('Spanish')
		expect(domain.Language.find('fr')).toBeUndefined()
	})

	it('creates and reconstitutes a Language', () => {
		const created = domain.Language.create({ code: 'fr', name: 'French' })
		expect(created.code).toEqual('fr')
		expect(created.name).toEqual('French')

		const reconstituted = domain.Language.reconstitute({ code: 'fr', name: 'French' })
		expect(reconstituted.code).toEqual('fr')
	})

	it('rejects invalid Language state', () => {
		expect(() => domain.Language.reconstitute({ code: '', name: 'French' })).toThrow()
		expect(() => domain.Language.reconstitute({ code: 'fr', name: '' })).toThrow()
	})
})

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

	it('keys the default Reader by the seeded User and Spanish Language', () => {
		const reader = domain.Reader.create()

		expect(reader.id).toEqual('1:es')
		expect(reader.user.id).toEqual('1')
		expect(reader.language.code).toEqual('es')
		expect(domain.DEFAULT_READER_ID).toEqual('1:es')
	})

	it('keys Readers by User and Language', () => {
		const reader = domain.Reader.create({
			user: domain.User.reconstitute({ id: '42' }),
			language: domain.Language.find('es')!,
		})

		expect(reader.id).toEqual('42:es')
	})

	it('isolates Words for the same surface word across Languages', () => {
		const spanish = domain.Reader.create()
		const french = domain.Reader.create({
			language: domain.Language.create({ code: 'fr', name: 'French' }),
		})

		const spanishText = spanish.addText({ title: 'es', content: 'hola hola' })
		const frenchText = french.addText({ title: 'fr', content: 'hola' })
		const spanishWord = spanish.words[0]
		const frenchWord = french.words[0]

		expect(spanishWord.id).not.toEqual(frenchWord.id)

		spanishText.complete()
		expect(spanishWord.status).toEqual('known')
		expect(spanishWord.seenCount).toEqual(2)
		expect(frenchWord.status).toEqual('unknown')
		expect(frenchWord.seenCount).toEqual(0)

		frenchWord.markAsDifficult()
		expect(frenchWord.status).toEqual('difficult')
		expect(frenchWord.seenCount).toEqual(1)
		expect(spanishWord.status).toEqual('known')
		expect(spanishWord.seenCount).toEqual(2)

		spanishText.complete()
		expect(spanishWord.seenCount).toEqual(4)
		expect(frenchWord.seenCount).toEqual(1)
		expect(spanishText.words[0].word).toBe(spanishWord)
		expect(frenchText.words[0].word).toBe(frenchWord)
	})

	it('rejects invalid persisted state', () => {
		expect(() =>
			domain.Reader.reconstitute({
				user: null as unknown as domain.User,
				language: domain.Language.find('es')!,
				texts: [],
				words: [],
			}),
		).toThrow()
		expect(() =>
			domain.Reader.reconstitute({
				user: domain.User.reconstitute({ id: '1' }),
				language: null as unknown as domain.Language,
				texts: [],
				words: [],
			}),
		).toThrow()
	})

	it('reconstitutes valid state', () => {
		const reader = domain.Reader.reconstitute({
			user: domain.User.reconstitute({ id: '1' }),
			language: domain.Language.find('es')!,
			texts: [],
			words: [],
		})

		expect(reader.id).toEqual('1:es')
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

	it('starts with a seen count of zero', () => {
		const word = domain.Word.create({ name: 'hello' })

		expect(word.seenCount).toEqual(0)
	})

	it('increments seen count when marking unknown as known or difficult', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsKnown()
		expect(word.seenCount).toEqual(1)

		word.markAsDifficult()
		expect(word.seenCount).toEqual(1)

		word.markAsUnknown()
		expect(word.seenCount).toEqual(1)

		word.markAsDifficult()
		expect(word.seenCount).toEqual(2)
	})

	it('does not increment seen count when clearing a word to unknown', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsKnown()
		word.markAsUnknown()
		expect(word.seenCount).toEqual(1)
	})

	it('does not increment seen count when clicking the existing status', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsUnknown()
		expect(word.seenCount).toEqual(0)

		word.markAsKnown()
		word.markAsKnown()
		expect(word.seenCount).toEqual(1)

		word.markAsDifficult()
		word.markAsDifficult()
		expect(word.seenCount).toEqual(1)
	})

	it('counts a new sighting when re-marking after clearing to unknown', () => {
		const word = domain.Word.create({ name: 'hello' })

		word.markAsKnown()
		word.markAsUnknown()
		word.markAsKnown()
		expect(word.seenCount).toEqual(2)

		word.markAsUnknown()
		word.markAsDifficult()
		expect(word.seenCount).toEqual(3)
	})

	it('reconstitutes persisted seen count and defaults legacy rows to zero', () => {
		const word = domain.Word.reconstitute({
			id: 'w1',
			name: 'hello',
			status: 'known',
			seenCount: 4,
		})
		expect(word.seenCount).toEqual(4)

		const legacy = domain.Word.reconstitute({ id: 'w2', name: 'hola', status: 'known' })
		expect(legacy.seenCount).toEqual(0)
	})

	it('rejects negative seen count on reconstitute', () => {
		expect(() =>
			domain.Word.reconstitute({
				id: 'w1',
				name: 'hello',
				status: 'known',
				seenCount: -1,
			}),
		).toThrow()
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
		const reader = domain.Reader.create()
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
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: '...!?' })

		expect(text.unfamiliarCount).toEqual(0)
		expect(text.unfamiliarPercentage).toEqual(0)
	})

	it('rounds unfamiliar percentage to the nearest whole percent', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'one two three' })

		reader.words.find((w) => w.name === 'one')!.markAsKnown()
		reader.words.find((w) => w.name === 'two')!.markAsKnown()

		expect(text.unfamiliarCount).toEqual(1)
		expect(text.unfamiliarPercentage).toEqual(33)
	})

	it('does not increment seen counts when adding a text', () => {
		const reader = domain.Reader.create()
		reader.addText({ title: 'title', content: 'hello hello world!' })

		for (const word of reader.words) {
			expect(word.seenCount).toEqual(0)
		}
	})

	it('completing a text increments seen counts by occurrence regardless of status', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'hola amigo hola, hola!' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		word('amigo').markAsKnown()
		word('amigo').markAsDifficult()

		text.complete()

		expect(word('hola').status).toEqual('known')
		expect(word('hola').seenCount).toEqual(3)
		expect(word('amigo').status).toEqual('difficult')
		expect(word('amigo').seenCount).toEqual(2)
		expect(reader.words.map((w) => w.name).sort()).toEqual(['amigo', 'hola'])
	})

	it('completing a text does not count already known words twice', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'hola hola' })
		const word = reader.words[0]

		word.markAsKnown()
		expect(word.seenCount).toEqual(1)

		text.complete()

		expect(word.seenCount).toEqual(3)
	})

	it('completing a text excludes punctuation and whitespace from seen counts', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'hi, there!\n' })

		text.complete()

		expect(
			reader.words.map((w) => ({ name: w.name, status: w.status, seen: w.seenCount })),
		).toEqual([
			{ name: 'hi', status: 'known', seen: 1 },
			{ name: 'there', status: 'known', seen: 1 },
		])
	})

	it('starts a new text as not completed', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'hello' })

		expect(text.completed).toEqual(false)
		expect(text.completionCount).toEqual(0)
		expect(text.firstCompletedAt).toBeUndefined()
		expect(text.lastCompletedAt).toBeUndefined()
	})

	it('records first completion timestamp, last completion timestamp and count 1', () => {
		vi.useFakeTimers()
		try {
			vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'))
			const reader = domain.Reader.create()
			const text = reader.addText({ title: 'title', content: 'hello' })

			text.complete()

			expect(text.completed).toEqual(true)
			expect(text.firstCompletedAt).toEqual(Date.parse('2026-01-01T10:00:00.000Z'))
			expect(text.lastCompletedAt).toEqual(Date.parse('2026-01-01T10:00:00.000Z'))
			expect(text.completionCount).toEqual(1)
		} finally {
			vi.useRealTimers()
		}
	})

	it('keeps first timestamp, updates last timestamp and increments count on re-completion', () => {
		vi.useFakeTimers()
		try {
			vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'))
			const reader = domain.Reader.create()
			const text = reader.addText({ title: 'title', content: 'hola hola' })
			const word = reader.words[0]

			text.complete()
			vi.setSystemTime(new Date('2026-01-03T15:30:00.000Z'))
			text.complete()

			expect(text.firstCompletedAt).toEqual(Date.parse('2026-01-01T10:00:00.000Z'))
			expect(text.lastCompletedAt).toEqual(Date.parse('2026-01-03T15:30:00.000Z'))
			expect(text.completionCount).toEqual(2)
			expect(word.seenCount).toEqual(4)
		} finally {
			vi.useRealTimers()
		}
	})

	it('stays completed after word status changes and reflects current unfamiliar stats', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'new content' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		text.complete()
		expect(text.completed).toEqual(true)
		expect(text.unfamiliarCount).toEqual(0)
		expect(text.unfamiliarPercentage).toEqual(0)

		word('new').markAsDifficult()
		expect(text.completed).toEqual(true)
		expect(text.completionCount).toEqual(1)
		expect(text.unfamiliarCount).toEqual(1)
		expect(text.unfamiliarPercentage).toEqual(50)

		word('content').markAsUnknown()
		expect(text.completed).toEqual(true)
		expect(text.unfamiliarCount).toEqual(2)
		expect(text.unfamiliarPercentage).toEqual(100)
	})

	it('reconstitutes completion state and treats legacy texts as never completed', () => {
		const textWord = domain.TextWord.reconstitute({ id: 'tw1', name: 'hi', order: 0 })
		const completed = domain.Text.reconstitute({
			id: 't1',
			title: 'title',
			content: 'hi',
			words: [textWord],
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
		})

		expect(completed.completed).toEqual(true)
		expect(completed.firstCompletedAt).toEqual(100)
		expect(completed.lastCompletedAt).toEqual(200)
		expect(completed.completionCount).toEqual(2)

		const legacy = domain.Text.reconstitute({
			id: 't2',
			title: 'title',
			content: 'hi',
			words: [],
		})

		expect(legacy.completed).toEqual(false)
		expect(legacy.firstCompletedAt).toBeUndefined()
		expect(legacy.lastCompletedAt).toBeUndefined()
		expect(legacy.completionCount).toEqual(0)
	})

	it('rejects invalid completion state', () => {
		expect(() =>
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				completionCount: -1,
			}),
		).toThrow()
	})

	it('rejects a completed text missing its completion dates', () => {
		expect(() =>
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				completionCount: 1,
			}),
		).toThrow()

		expect(() =>
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				firstCompletedAt: 100,
				completionCount: 1,
			}),
		).toThrow()

		expect(() =>
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				lastCompletedAt: 100,
				completionCount: 1,
			}),
		).toThrow()
	})

	it('returns the completion outcome excluding already known, difficult and non-word content', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'uno dos dos tres, tres tres!' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		word('uno').markAsKnown()
		word('dos').markAsDifficult()

		const outcome = text.complete()

		expect(outcome.newlyKnownCount).toEqual(1)
		expect(outcome.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(outcome.remainingDifficultCount).toEqual(1)
		expect(outcome.unfamiliarPercentage).toEqual(33)
		expect(text.lastCompletionOutcome).toEqual(outcome)
	})

	it('returns fresh outcomes on re-completion with the latest newly known words', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'uno dos' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		word('dos').markAsDifficult()
		const first = text.complete()
		expect(first.newlyKnownWords.map((w) => w.name)).toEqual(['uno'])
		expect(first.remainingDifficultCount).toEqual(1)
		expect(first.unfamiliarPercentage).toEqual(50)

		word('uno').markAsUnknown()
		const second = text.complete()
		expect(second.newlyKnownWords.map((w) => w.name)).toEqual(['uno'])
		expect(second.newlyKnownCount).toEqual(1)
		expect(second.remainingDifficultCount).toEqual(1)
		expect(second.unfamiliarPercentage).toEqual(50)
		expect(text.lastCompletionOutcome).toEqual(second)
	})

	it('reports an empty newly known list when every word is already known or difficult', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'uno dos' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!

		word('uno').markAsKnown()
		word('dos').markAsDifficult()

		const outcome = text.complete()

		expect(outcome.newlyKnownCount).toEqual(0)
		expect(outcome.newlyKnownWords).toEqual([])
		expect(outcome.remainingDifficultCount).toEqual(1)
		expect(outcome.unfamiliarPercentage).toEqual(50)
	})

	it('round-trips the most recent newly known word ids through reconstitute', () => {
		const reader = domain.Reader.create()
		const text = reader.addText({ title: 'title', content: 'old new new' })
		const word = (name: string) => reader.words.find((w) => w.name === name)!
		word('old').markAsKnown()

		text.complete()

		const reconstituted = domain.Text.reconstitute({
			id: text.id,
			title: text.title,
			content: text.content,
			words: text.words,
			firstCompletedAt: text.firstCompletedAt,
			lastCompletedAt: text.lastCompletedAt,
			completionCount: text.completionCount,
			lastNewlyKnownWordIds: text.lastNewlyKnownWordIds,
		})

		expect(reconstituted.lastCompletionOutcome.newlyKnownWords.map((w) => w.name)).toEqual(['new'])
		expect(reconstituted.lastCompletionOutcome.remainingDifficultCount).toEqual(0)
		expect(reconstituted.lastCompletionOutcome.unfamiliarPercentage).toEqual(0)
	})

	it('treats legacy texts without newly known word ids as having an empty outcome list', () => {
		const reader = domain.Reader.create()
		const source = reader.addText({ title: 'title', content: 'hola' })
		const legacy = domain.Text.reconstitute({
			id: source.id,
			title: source.title,
			content: source.content,
			words: source.words,
		})

		expect(legacy.lastNewlyKnownWordIds).toEqual([])
		expect(legacy.lastCompletionOutcome.newlyKnownWords).toEqual([])
		expect(legacy.lastCompletionOutcome.newlyKnownCount).toEqual(0)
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
	it('classifies content into words, punctuation, whitespace and newlines', () => {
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
