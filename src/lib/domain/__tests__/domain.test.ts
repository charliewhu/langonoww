import { describe, it, expect, expectTypeOf } from 'vitest'
import * as domain from '#lib/domain'

const createSpanish = () => new domain.Language({ code: 'es', name: 'Spanish' })
const createUser = (id = '1') => domain.User.reconstitute({ id })
function createReader({
	user = createUser(),
	language = createSpanish(),
}: { user?: domain.User; language?: domain.Language } = {}) {
	return domain.Reader.create({ user, language })
}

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
	it('constructs a validated Language', () => {
		const language = new domain.Language({ code: 'fr', name: 'French' })

		expect(language.code).toEqual('fr')
		expect(language.name).toEqual('French')
	})

	it('rejects invalid Language state', () => {
		expect(() => new domain.Language({ code: '', name: 'French' })).toThrow()
		expect(() => new domain.Language({ code: 'fr', name: '' })).toThrow()
	})
})

describe('Translation', () => {
	it('constructs a validated Translation and formats it with its part of speech', () => {
		const translation = new domain.Translation({ text: 'friend', partOfSpeech: 'n' })

		expect(translation.text).toEqual('friend')
		expect(translation.partOfSpeech).toEqual('n')
		expect(translation.format()).toEqual('friend (n)')
	})

	it('rejects invalid Translation state', () => {
		expect(() => new domain.Translation({ text: '', partOfSpeech: 'n' })).toThrow()
		expect(() => new domain.Translation({ text: 'friend', partOfSpeech: '' })).toThrow()
	})
})

describe('Reader', () => {
	it('requires explicit User and Language when created', () => {
		// @ts-expect-error Reader.create requires explicit User and Language
		expect(() => domain.Reader.create()).toThrow()
		expect(() =>
			domain.Reader.create({
				user: createUser(),
				language: createSpanish(),
			}),
		).not.toThrow()
	})

	it('exposes read-only collections through getters', () => {
		const reader = createReader()
		const text = reader.addText({ title: 'title', content: 'hola' })

		expectTypeOf(reader.texts).toEqualTypeOf<readonly domain.Text[]>()
		expectTypeOf(reader.words).toEqualTypeOf<readonly domain.Word[]>()
		expectTypeOf(text.words).toEqualTypeOf<readonly domain.TextWord[]>()
		expectTypeOf(text.lastNewlyKnownWordIds).toEqualTypeOf<readonly string[]>()
		expect(reader.texts).toHaveLength(1)
		expect(reader.words).toHaveLength(1)
		expect(text.words).toHaveLength(1)
		expect(text.lastNewlyKnownWordIds).toEqual([])
	})

	it('keys Readers by User and Language', () => {
		const reader = createReader({
			user: createUser('42'),
			language: createSpanish(),
		})

		expect(reader.id).toEqual('42:es')
		expect(reader.user.id).toEqual('42')
		expect(reader.language.code).toEqual('es')
	})

	it('rejects invalid persisted state', () => {
		expect(() =>
			domain.Reader.reconstitute({
				user: null as unknown as domain.User,
				language: createSpanish(),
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
		expect(() =>
			domain.Reader.reconstitute({
				user: { id: '1' } as unknown as domain.User,
				language: createSpanish(),
				texts: [],
				words: [],
			}),
		).toThrow()
		expect(() =>
			domain.Reader.reconstitute({
				user: domain.User.reconstitute({ id: '1' }),
				language: { code: 'es', name: 'Spanish' } as unknown as domain.Language,
				texts: [],
				words: [],
			}),
		).toThrow()
	})

	it('rejects plain objects when creating a Reader', () => {
		expect(() =>
			domain.Reader.create({
				user: { id: '1' } as unknown as domain.User,
				language: createSpanish(),
			}),
		).toThrow()
		expect(() =>
			domain.Reader.create({
				user: createUser(),
				language: { code: 'es', name: 'Spanish' } as unknown as domain.Language,
			}),
		).toThrow()
	})

	it('reconstitutes valid state', () => {
		const reader = domain.Reader.reconstitute({
			user: domain.User.reconstitute({ id: '1' }),
			language: createSpanish(),
			texts: [],
			words: [],
		})

		expect(reader.id).toEqual('1:es')
		expect(reader.texts).toEqual([])
		expect(reader.words).toEqual([])
	})
})

describe('Word', () => {
	it('creates an unknown Word with a generated id', () => {
		const word = domain.Word.create({ name: 'Hello' })

		expect(word.id).toBeTruthy()
		expect(word.name).toEqual('hello')
		expect(word.status).toEqual('unknown')
	})

	it('reconstitutes persisted status', () => {
		const word = domain.Word.reconstitute({
			id: 'w1',
			name: 'hello',
			status: 'known',
			seenCount: 0,
		})

		expect(word.id).toEqual('w1')
		expect(word.status).toEqual('known')
	})

	it('reconstitutes persisted Seen count', () => {
		const word = domain.Word.reconstitute({
			id: 'w1',
			name: 'hello',
			status: 'known',
			seenCount: 4,
		})
		expect(word.seenCount).toEqual(4)
	})

	it('rejects negative Seen count on reconstitute', () => {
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
			domain.Word.reconstitute({ id: 'w1', name: 'hello', status: 'invalid', seenCount: 0 }),
		).toThrow()
		expect(() =>
			domain.Word.reconstitute({
				id: '',
				name: 'hello',
				status: 'unknown',
				seenCount: 0,
			}),
		).toThrow()
		expect(() =>
			domain.Word.reconstitute({
				id: 'w1',
				name: '',
				status: 'unknown',
				seenCount: 0,
			}),
		).toThrow()
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Word.reconstitute({ id: 'w1', name: 'hello', status: 'known' }),
		).toThrow(/Invalid word seen count/)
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
			completionCount: 0,
			lastNewlyKnownWordIds: [],
		})

		expect(text.words).toHaveLength(1)
		expect(text.words[0]).toBe(textWord)
	})

	it('rejects invalid persisted state', () => {
		const valid = {
			id: 't1',
			title: 'title',
			content: 'hi',
			words: [],
			completionCount: 0,
			lastNewlyKnownWordIds: [],
		}
		expect(() => domain.Text.reconstitute(valid)).not.toThrow()
		expect(() => domain.Text.reconstitute({ ...valid, id: '' })).toThrow()
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Text.reconstitute({ ...valid, title: undefined }),
		).toThrow()
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				lastNewlyKnownWordIds: [],
			}),
		).toThrow(/Invalid text completion count/)
		expect(() =>
			// @ts-expect-error testing invalid persisted data
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				completionCount: 0,
			}),
		).toThrow(/Invalid text newly known word ids/)
	})

	it('reconstitutes completion state', () => {
		const textWord = domain.TextWord.reconstitute({ id: 'tw1', name: 'hi', order: 0 })
		const completed = domain.Text.reconstitute({
			id: 't1',
			title: 'title',
			content: 'hi',
			words: [textWord],
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
			lastNewlyKnownWordIds: [],
		})

		expect(completed.completed).toEqual(true)
		expect(completed.firstCompletedAt).toEqual(100)
		expect(completed.lastCompletedAt).toEqual(200)
		expect(completed.completionCount).toEqual(2)
	})

	it('rejects invalid completion state', () => {
		expect(() =>
			domain.Text.reconstitute({
				id: 't1',
				title: 'title',
				content: 'hi',
				words: [],
				completionCount: -1,
				lastNewlyKnownWordIds: [],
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
				lastNewlyKnownWordIds: [],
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
				lastNewlyKnownWordIds: [],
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
				lastNewlyKnownWordIds: [],
			}),
		).toThrow()
	})

	it('round-trips the most recent newly known Word ids through reconstitute', () => {
		const reader = createReader()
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

		expect(reconstituted.lastNewlyKnownWordIds).toEqual([word('new').id])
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

	it('rejects a plain object as a Word', () => {
		expect(() =>
			domain.TextWord.create({
				name: 'hello',
				order: 0,
				word: { id: 'w1', name: 'hello' } as unknown as domain.Word,
			}),
		).toThrow()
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
