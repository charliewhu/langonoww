import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('services', () => {
	const readerId = '1:es'
	const title = 'title'
	let content = 'New text content'

	let uow: ReturnType<typeof createTestServices>['uow']
	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices, uow } = createTestServices())
	})

	describe('marking text complete', () => {
		it('can mark text as complete', async () => {
			const newText = await appServices.text.createText(readerId, { title, content })

			await appServices.text.completeText(readerId, newText!.id)

			const completed = (await appServices.text.getText(readerId, newText.id))!
			expect(
				completed.words.filter((w) => w.word).every((w) => w.word?.status == 'known'),
			).toBeTruthy()
		})

		it('doesnt override difficult words', async () => {
			const newText = await appServices.text.createText(readerId, { title, content })
			await appServices.word.markWordDifficult(readerId, newText.words[0].word!.id)

			expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(1)

			await appServices.text.completeText(readerId, newText.id)

			expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(1)
		})

		it('increments seen counts by occurrence regardless of status', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'hola amigo hola, hola!',
			})
			const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!

			await appServices.word.markWordDifficult(readerId, word('amigo').id)
			await appServices.word.markWordKnown(readerId, word('hola').id)

			await appServices.text.completeText(readerId, newText.id)

			const saved = await appServices.word.getWords(readerId)
			expect(saved.find((w) => w.name === 'hola')!.seenCount).toEqual(4)
			expect(saved.find((w) => w.name === 'hola')!.status).toEqual('known')
			expect(saved.find((w) => w.name === 'amigo')!.seenCount).toEqual(2)
			expect(saved.find((w) => w.name === 'amigo')!.status).toEqual('difficult')
		})

		it('re-completing a text increments seen counts again', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'repeat repeat',
			})

			await appServices.text.completeText(readerId, newText.id)
			await appServices.text.completeText(readerId, newText.id)

			expect((await appServices.word.getWords(readerId))[0].seenCount).toEqual(4)
		})

		it('excludes punctuation and whitespace from seen increments', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'hi, there!\n',
			})

			await appServices.text.completeText(readerId, newText.id)

			const words = await appServices.word.getWords(readerId)
			expect(words.map((w) => [w.name, w.seenCount])).toEqual([
				['hi', 1],
				['there', 1],
			])
		})

		it('records completion state and persists it', async () => {
			vi.useFakeTimers()
			try {
				vi.setSystemTime(new Date('2026-02-01T09:00:00.000Z'))
				const newText = await appServices.text.createText(readerId, {
					title,
					content: 'hola',
				})

				await appServices.text.completeText(readerId, newText.id)

				const loaded = await appServices.text.getText(readerId, newText.id)
				expect(loaded!.completed).toEqual(true)
				expect(loaded!.completionCount).toEqual(1)
				expect(loaded!.firstCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
				expect(loaded!.lastCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
			} finally {
				vi.useRealTimers()
			}
		})

		it('keeps first completion timestamp, updates last and increments count on re-completion', async () => {
			vi.useFakeTimers()
			try {
				vi.setSystemTime(new Date('2026-02-01T09:00:00.000Z'))
				const newText = await appServices.text.createText(readerId, {
					title,
					content: 'repeat repeat',
				})

				await appServices.text.completeText(readerId, newText.id)
				vi.setSystemTime(new Date('2026-02-05T18:00:00.000Z'))
				await appServices.text.completeText(readerId, newText.id)

				const loaded = await appServices.text.getText(readerId, newText.id)
				expect(loaded!.completed).toEqual(true)
				expect(loaded!.firstCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
				expect(loaded!.lastCompletedAt).toEqual(Date.parse('2026-02-05T18:00:00.000Z'))
				expect(loaded!.completionCount).toEqual(2)
				expect((await appServices.word.getWords(readerId))[0].seenCount).toEqual(4)
			} finally {
				vi.useRealTimers()
			}
		})

		it('throws a typed not-found error when completing a missing text', async () => {
			const error = await appServices.text
				.completeText(readerId, 'missing')
				.catch((caught) => caught)

			expect(error).toBeInstanceOf(services.NotFoundError)
			expect(error.message).toEqual('Text not found')
		})

		it('returns the completion summary and persists it for the getter', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'uno dos dos tres, tres tres!',
			})
			const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
			await appServices.word.markWordKnown(readerId, word('uno').id)
			await appServices.word.markWordDifficult(readerId, word('dos').id)

			const summary = await appServices.text.completeText(readerId, newText.id)

			expect(summary.newlyKnownCount).toEqual(1)
			expect(summary.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
			expect(summary.remainingDifficultCount).toEqual(1)
			expect(summary.unfamiliarPercentage).toEqual(33)

			const persisted = (await appServices.text.getTextCompletionSummary(readerId, newText.id))!
			expect(persisted.newlyKnownCount).toEqual(1)
			expect(persisted.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
			expect(persisted.remainingDifficultCount).toEqual(1)
			expect(persisted.unfamiliarPercentage).toEqual(33)
		})

		it('returns fresh summaries when re-completing a text', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'hola amigo',
			})
			const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
			await appServices.word.markWordDifficult(readerId, word('amigo').id)

			const first = await appServices.text.completeText(readerId, newText.id)
			expect(first.newlyKnownWords.map((w) => w.name)).toEqual(['hola'])

			await appServices.word.markWordUnknown(readerId, word('hola').id)
			await appServices.text.completeText(readerId, newText.id)
			const second = (await appServices.text.getTextCompletionSummary(readerId, newText.id))!

			expect(second.newlyKnownCount).toEqual(1)
			expect(second.newlyKnownWords.map((w) => w.name)).toEqual(['hola'])
			expect(second.remainingDifficultCount).toEqual(1)
			expect(second.unfamiliarPercentage).toEqual(50)
		})

		it('composes historical newly known words with live difficult and unfamiliar stats', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'uno dos dos tres, tres tres!',
			})
			const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
			await appServices.word.markWordKnown(readerId, word('uno').id)
			await appServices.word.markWordDifficult(readerId, word('dos').id)
			await appServices.text.completeText(readerId, newText.id)

			await appServices.word.markWordUnknown(readerId, word('tres').id)
			const afterReopening = (await appServices.text.getTextCompletionSummary(
				readerId,
				newText.id,
			))!
			expect(afterReopening.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
			expect(afterReopening.newlyKnownCount).toEqual(1)
			expect(afterReopening.remainingDifficultCount).toEqual(1)
			expect(afterReopening.unfamiliarPercentage).toEqual(83)

			await appServices.word.markWordKnown(readerId, word('dos').id)
			const afterResolvingDifficult = (await appServices.text.getTextCompletionSummary(
				readerId,
				newText.id,
			))!
			expect(afterResolvingDifficult.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
			expect(afterResolvingDifficult.remainingDifficultCount).toEqual(0)
			expect(afterResolvingDifficult.unfamiliarPercentage).toEqual(50)
		})

		it('returns undefined when getting the completion summary for a missing text', async () => {
			await expect(
				appServices.text.getTextCompletionSummary(readerId, 'missing'),
			).resolves.toBeUndefined()
		})
	})

	describe('unfamiliar statistics', () => {
		it('counts unfamiliar word occurrences and rounds the percentage', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'Hello, hello world! The cat',
			})
			const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
			await appServices.word.markWordKnown(readerId, word('hello').id)
			await appServices.word.markWordDifficult(readerId, word('world').id)
			await appServices.word.markWordKnown(readerId, word('the').id)

			const updated = (await appServices.text.getText(readerId, newText.id))!
			// Word occurrences: hello (known) x2, world (difficult), the (known), cat (unknown)
			expect(services.getTextUnfamiliarStats(updated)).toEqual({
				unfamiliarCount: 2,
				unfamiliarPercentage: 40,
			})
		})

		it('has zero unfamiliar count and percentage for a text with no words', async () => {
			const text = await appServices.text.createText(readerId, { title, content: '...!?' })

			expect(services.getTextUnfamiliarStats(text)).toEqual({
				unfamiliarCount: 0,
				unfamiliarPercentage: 0,
			})
		})

		it('rounds the unfamiliar percentage to the nearest whole percent', async () => {
			const text = await appServices.text.createText(readerId, {
				title,
				content: 'one two three',
			})
			const word = (name: string) => text.words.find((w) => w.word?.name === name)!.word!
			await appServices.word.markWordKnown(readerId, word('one').id)
			await appServices.word.markWordKnown(readerId, word('two').id)

			const updated = (await appServices.text.getText(readerId, text.id))!
			expect(services.getTextUnfamiliarStats(updated)).toEqual({
				unfamiliarCount: 1,
				unfamiliarPercentage: 33,
			})
		})

		it('updates live as word statuses change even after completion', async () => {
			const text = await appServices.text.createText(readerId, { title, content: 'new content' })
			const word = (name: string) => text.words.find((w) => w.name === name)!.word!
			await appServices.text.completeText(readerId, text.id)
			const completed = (await appServices.text.getText(readerId, text.id))!

			expect(services.getTextUnfamiliarStats(completed)).toEqual({
				unfamiliarCount: 0,
				unfamiliarPercentage: 0,
			})

			await appServices.word.markWordDifficult(readerId, word('new').id)
			const afterDifficult = (await appServices.text.getText(readerId, text.id))!

			expect(services.getTextUnfamiliarStats(afterDifficult)).toEqual({
				unfamiliarCount: 1,
				unfamiliarPercentage: 50,
			})
		})
	})

	describe('seen counts', () => {
		it('starts words at zero when adding a text', async () => {
			await appServices.text.createText(readerId, { title, content: 'hello hello' })

			for (const word of await appServices.word.getWords(readerId)) {
				expect(word.seenCount).toEqual(0)
			}
		})

		it('marking commands follow the seen increment rules', async () => {
			const newText = await appServices.text.createText(readerId, {
				title,
				content: 'repeat repeat',
			})
			const wordId = newText.words[0].word!.id
			const seen = async () => (await appServices.word.getWords(readerId))[0].seenCount

			await appServices.word.markWordKnown(readerId, wordId)
			expect(await seen()).toEqual(1)

			await appServices.word.markWordKnown(readerId, wordId)
			expect(await seen()).toEqual(1)

			await appServices.word.markWordDifficult(readerId, wordId)
			expect(await seen()).toEqual(1)

			await appServices.word.markWordKnown(readerId, wordId)
			expect(await seen()).toEqual(1)

			await appServices.word.markWordUnknown(readerId, wordId)
			expect(await seen()).toEqual(1)

			await appServices.word.markWordDifficult(readerId, wordId)
			expect(await seen()).toEqual(2)

			await appServices.word.markWordUnknown(readerId, wordId)
			await appServices.word.markWordKnown(readerId, wordId)
			expect(await seen()).toEqual(3)
		})
	})
	describe('words', () => {
		it('can retrieve word list', async () => {
			await appServices.text.createText(readerId, { title, content })

			const words = await appServices.word.getWords(readerId)

			expect(words).toHaveLength(content.split(' ').length)
		})

		it('gets known words count', async () => {
			const newText = await appServices.text.createText(readerId, { title, content })
			await appServices.word.markWordKnown(readerId, newText.words[0].word!.id)

			const c = await appServices.word.getKnownWordsCount(readerId)

			expect(c).toEqual(1)
		})

		it('does not add punctuation to words', async () => {
			// eg a single quote shouldnt be added to words
			// if surrounded by spaces / punctuation
			await appServices.text.createText(readerId, { title, content: "hello ' world" })

			const savedReader = appServices.reader.getReader(readerId)
			expect(savedReader?.words.map((w) => w.name)).toEqual(['hello', 'world'])
		})
	})

	it('gets difficult words count', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		await appServices.word.markWordDifficult(readerId, newText.words[0].word!.id)
		await appServices.word.markWordDifficult(readerId, newText.words[2].word!.id)

		const c = await appServices.word.getDifficultWordsCount(readerId)

		expect(c).toEqual(2)
	})

	it('can mark words as difficult', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(readerId, wordId)

		const diffWords = await appServices.word.getWords(readerId)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		const c = await appServices.word.getDifficultWordsCount(readerId)

		expect(c).toEqual(1)
	})

	it('can mark words as unknown', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordKnown(readerId, wordId)

		await appServices.word.markWordUnknown(readerId, wordId)

		const words = await appServices.word.getWords(readerId)
		expect(words.find((w) => w.id === wordId)?.status).toEqual('unknown')
		expect(await appServices.word.getKnownWordsCount(readerId)).toEqual(0)
	})

	it('can mark duplicate words as difficult', async () => {
		// when we have the same word twice in a text
		const newText = await appServices.text.createText(readerId, { title, content: 'repeat repeat' })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(readerId, wordId)

		const diffWords = await appServices.word.getWords(readerId)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		const c = await appServices.word.getDifficultWordsCount(readerId)

		expect(c).toEqual(1)
	})

	it('loads text', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })

		const text = await appServices.text.getText(readerId, newText!.id)

		expect(text!.words[0].name).toEqual(content.split(' ')[0])
		expect(text!.words).toHaveLength(5)
	})

	it('gets reader with texts', async () => {
		appServices.text.createText(readerId, { title, content })

		const title2 = 'another title'
		appServices.text.createText(readerId, { title: title2, content: 'other stuff' })

		const retrievedReader = appServices.reader.getReader(readerId)!

		expect(retrievedReader.texts.length).toEqual(2)
		expect(retrievedReader.texts[0].title).toEqual(title)
		expect(retrievedReader.texts[1].title).toEqual(title2)
	})

	it('creates text and saves to repository', async () => {
		const text = await appServices.text.createText(readerId, { title, content })

		expect(text).toBeDefined()
		expect(text!.title).toEqual(title)
		expect(text!.content).toEqual(content)

		const savedReader = appServices.reader.getReader(readerId)
		expect(savedReader).toBeDefined()
		if (!savedReader) throw new Error()
		expect(savedReader.texts).toHaveLength(1)
		expect(savedReader.texts[0]).toEqual(text)
	})

	it('creates text with accent', async () => {
		content = "j'avais une bierre"
		const text = await appServices.text.createText(readerId, { title, content })

		expect(text).toBeDefined()
		expect(text!.title).toEqual(title)
		expect(text!.content).toEqual(content)

		const savedReader = appServices.reader.getReader(readerId)
		expect(savedReader).toBeDefined()
		if (!savedReader) throw new Error()
		expect(savedReader.texts).toHaveLength(1)
		expect(savedReader.texts[0]).toEqual(text)
	})

	it('throws a typed not-found error when creating text for a non-existent reader', async () => {
		const error = await appServices.text
			.createText('non-existent', { title, content })
			.catch((caught) => caught)

		expect(error).toBeInstanceOf(services.NotFoundError)
		expect(error.message).toEqual('Reader not found')
	})

	it('rejects empty title or content through domain validation', async () => {
		await expect(appServices.text.createText(readerId, { title: '', content })).rejects.toThrow(
			'Invalid text title',
		)

		await expect(appServices.text.createText(readerId, { title, content: '' })).rejects.toThrow(
			'Invalid text content',
		)
	})

	it('parses words from text content', async () => {
		const content = 'Hello, world! This is a test.'
		const text = await appServices.text.createText(readerId, { title, content })

		const reader = appServices.reader.getReader(readerId)!

		expect(text).toBeDefined()
		expect(reader.words).toHaveLength(6)
		expect(text!.words).toHaveLength(14)
		expect(text!.words[0].name).toEqual('Hello')
		expect(text!.words[1].name).toEqual(',')
		expect(text!.words[2].name).toEqual(' ')
		expect(text!.words[3].name).toEqual('world')
		expect(text!.words[4].name).toEqual('!')
		expect(text!.words[5].name).toEqual(' ')
		expect(text!.words[6].name).toEqual('This')
	})

	it('creates words for text', async () => {
		const content = 'Hello world'
		await appServices.text.createText(readerId, { title, content })

		const savedReader = appServices.reader.getReader(readerId)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(2)
		expect(savedReader.words[0].name).toEqual('hello')
		expect(savedReader.words[1].name).toEqual('world')
		expect(savedReader.words[0].status).toEqual('unknown')
		expect(savedReader.words[1].status).toEqual('unknown')
	})

	it('doesnt create duplicate words', async () => {
		const content = 'Hello hello'
		await appServices.text.createText(readerId, { title, content })
		const savedReader = appServices.reader.getReader(readerId)

		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(1)
		expect(savedReader.words[0].name).toEqual('hello')
	})

	it('handles contractions', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'contract',
			content: "j'avais une bierre",
		})
		const textWords = text.words.map((w) => w.name)
		expect(textWords).toEqual(["j'avais", ' ', 'une', ' ', 'bierre'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(3)
		expect(reader.words.map((w) => w.name)).toContain("j'avais")
	})

	it('handles newline-only content', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'newlines',
			content: '\n\n\n',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['\n', '\n', '\n'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles accented characters', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'accented',
			content: 'café naïve résumé',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['café', ' ', 'naïve', ' ', 'résumé'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles emoji characters', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'emojis',
			content: '🌟 Star power 🚀',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['🌟', ' ', 'Star', ' ', 'power', ' ', '🚀'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles mixed punctuation patterns', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'punctuation',
			content: 'Hello, world! How are you?',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual([
			'Hello',
			',',
			' ',
			'world',
			'!',
			' ',
			'How',
			' ',
			'are',
			' ',
			'you',
			'?',
		])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(5)
	})

	it('handles complex punctuation', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'complex punctuation',
			content: '"Hello," she said; "how are you?"',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual([
			'"',
			'Hello',
			',',
			'"',
			' ',
			'she',
			' ',
			'said',
			';',
			' ',
			'"',
			'how',
			' ',
			'are',
			' ',
			'you',
			'?',
			'"',
		])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(6)
	})

	it('handles special characters', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'special',
			content: '@user #tag $100 %50',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['@user', ' ', '#tag', ' ', '$100', ' ', '%50'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles contractions with apostrophes', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'contractions',
			content: "don't can't won't",
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(["don't", ' ', "can't", ' ', "won't"])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles numbers mixed with text', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'numbers',
			content: '123numbers456 abc123',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['123numbers456', ' ', 'abc123'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles hyphenated words', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'hyphenated',
			content: 'word-together state-of-the-art',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['word-together', ' ', 'state-of-the-art'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles colons and spaces', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'colon spaces',
			content: 'Word: Another: thing',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['Word', ':', ' ', 'Another', ':', ' ', 'thing'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles multiple consecutive spaces', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'multiple spaces',
			content: 'Hello  world',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['Hello', ' ', ' ', 'world'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles mixed unicode and punctuation', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'mixed unicode',
			content: 'café, naïve!',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['café', ',', ' ', 'naïve', '!'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles currency symbols', async () => {
		const text = await appServices.text.createText(readerId, {
			title: 'currency',
			content: '$100 €200 ¥300',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['$100', ' ', '€200', ' ', '¥300'])

		const reader = (await appServices.reader.getReader(readerId))!
		expect(reader.words).toHaveLength(0)
	})

	it('can mark word as difficult', async () => {
		const text = await appServices.text.createText(readerId, { title, content: 'hello world' })
		const wordId = text.words[0].word!.id

		await appServices.word.markWordDifficult(readerId, wordId)

		const words = await appServices.word.getWords(readerId)
		expect(words.find((word) => word.id === wordId)?.status).toEqual('difficult')
	})

	it('does not duplicate words across texts', async () => {
		await appServices.text.createText(readerId, { title: 'text1', content: 'hello world' })
		await appServices.text.createText(readerId, { title: 'text2', content: 'hello there' })

		const savedReader = appServices.reader.getReader(readerId)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(3)
		expect(savedReader.words.map((w) => w.name)).toEqual(['hello', 'world', 'there'])
	})

	describe('language isolation', () => {
		it('keeps Words, statuses, and seen counts independent per Language', async () => {
			const frenchLanguage = new domain.Language({ code: 'fr', name: 'French' })
			const user = domain.User.reconstitute({ id: '1' })
			const frenchReaderId = domain.readerIdFor(user.id, frenchLanguage.code)
			uow.readers.save(domain.Reader.create({ user, language: frenchLanguage }))

			const spanishText = await appServices.text.createText(readerId, {
				title: 'es',
				content: 'hola hola',
			})
			await appServices.text.createText(frenchReaderId, { title: 'fr', content: 'hola' })

			const spanishWord = (await appServices.word.getWords(readerId))[0]
			const frenchWord = (await appServices.word.getWords(frenchReaderId))[0]
			expect(spanishWord.name).toEqual('hola')
			expect(frenchWord.name).toEqual('hola')
			expect(spanishWord.id).not.toEqual(frenchWord.id)

			await appServices.word.markWordKnown(readerId, spanishWord.id)
			await appServices.text.completeText(readerId, spanishText.id)
			await appServices.word.markWordDifficult(frenchReaderId, frenchWord.id)

			expect(await appServices.word.getKnownWordsCount(readerId)).toEqual(1)
			expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(0)
			expect(await appServices.word.getKnownWordsCount(frenchReaderId)).toEqual(0)
			expect(await appServices.word.getDifficultWordsCount(frenchReaderId)).toEqual(1)

			const spanishWords = await appServices.word.getWords(readerId)
			const frenchWords = await appServices.word.getWords(frenchReaderId)
			expect(spanishWords.map((word) => [word.id, word.status, word.seenCount])).toEqual([
				[spanishWord.id, 'known', 3],
			])
			expect(frenchWords.map((word) => [word.id, word.status, word.seenCount])).toEqual([
				[frenchWord.id, 'difficult', 1],
			])
		})
	})

	describe('transactions', () => {
		it('rolls back word changes when a command fails before saving', async () => {
			const newText = await appServices.text.createText(readerId, { title, content: 'hola' })
			const wordId = newText.words[0].word!.id
			const originalSave = uow.readers.save.bind(uow.readers)
			uow.readers.save = () => {
				throw new Error('save failed')
			}

			await expect(appServices.word.markWordKnown(readerId, wordId)).rejects.toThrow('save failed')

			uow.readers.save = originalSave
			const words = await appServices.word.getWords(readerId)
			expect(words.find((word) => word.id === wordId)?.status).toEqual('unknown')
		})

		it('commits command changes when work resolves', async () => {
			const newText = await appServices.text.createText(readerId, { title, content: 'hola' })
			const wordId = newText.words[0].word!.id

			await appServices.word.markWordKnown(readerId, wordId)

			const words = await appServices.word.getWords(readerId)
			expect(words.find((word) => word.id === wordId)?.status).toEqual('known')
		})
	})

	describe('query semantics', () => {
		it('returns undefined for a missing Reader', () => {
			expect(appServices.reader.getReader('missing')).toBeUndefined()
		})

		it('returns undefined for a missing Text or missing Reader', async () => {
			expect(await appServices.text.getText(readerId, 'missing')).toBeUndefined()
			expect(await appServices.text.getText('missing', 'missing')).toBeUndefined()
		})

		it('returns undefined completion summary for a missing Text or missing Reader', async () => {
			expect(await appServices.text.getTextCompletionSummary(readerId, 'missing')).toBeUndefined()
			expect(await appServices.text.getTextCompletionSummary('missing', 'missing')).toBeUndefined()
		})

		it('returns undefined for a missing Word or missing Reader', async () => {
			const newText = await appServices.text.createText(readerId, { title, content: 'hola' })
			const wordId = newText.words[0].word!.id

			expect(await appServices.word.getWord(readerId, wordId)).toBeDefined()
			expect(await appServices.word.getWord(readerId, 'missing')).toBeUndefined()
			expect(await appServices.word.getWord('missing', wordId)).toBeUndefined()
		})

		it('returns empty collections and zero counts for a missing Reader', async () => {
			expect(await appServices.word.getWords('missing')).toEqual([])
			expect(await appServices.word.getKnownWords('missing')).toEqual([])
			expect(await appServices.word.getKnownWordsCount('missing')).toEqual(0)
			expect(await appServices.word.getDifficultWordsCount('missing')).toEqual(0)
		})
	})

	describe('command errors for a missing Reader', () => {
		it('throws NotFoundError from every command requiring a Reader', async () => {
			const commands = [
				() => appServices.text.createText('missing', { title, content }),
				() => appServices.text.completeText('missing', 'missing'),
				() => appServices.word.markWordDifficult('missing', 'missing'),
				() => appServices.word.markWordKnown('missing', 'missing'),
				() => appServices.word.markWordUnknown('missing', 'missing'),
			]

			for (const command of commands) {
				const error = await command().catch((caught) => caught)

				expect(error).toBeInstanceOf(services.NotFoundError)
				expect(error.message).toEqual('Reader not found')
			}
		})
	})

	describe('mark word errors', () => {
		async function expectNotFound(promise: Promise<unknown>, message: string) {
			const error = await promise.catch((caught) => caught)

			expect(error).toBeInstanceOf(services.NotFoundError)
			expect((error as Error).message).toEqual(message)
		}

		it('markWordDifficult throws NotFoundError when word is missing', async () => {
			await expectNotFound(
				appServices.word.markWordDifficult(readerId, 'missing'),
				'Word not found',
			)
		})

		it('markWordKnown throws NotFoundError when word is missing', async () => {
			await expectNotFound(appServices.word.markWordKnown(readerId, 'missing'), 'Word not found')
		})

		it('markWordUnknown throws NotFoundError when word is missing', async () => {
			await expectNotFound(appServices.word.markWordUnknown(readerId, 'missing'), 'Word not found')
		})
	})
})
