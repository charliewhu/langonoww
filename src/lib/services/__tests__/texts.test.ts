import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('texts', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const french = new domain.Language({ code: 'fr', name: 'French' })
	const title = 'title'
	const content = 'New text content'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('creates a Text and saves it to the repository', async () => {
		const text = await appServices.text.createText(spanish, { title, content })

		expect(text).toBeDefined()
		expect(text!.title).toEqual(title)
		expect(text!.content).toEqual(content)

		const savedReader = appServices.reader.getReader(spanish)
		expect(savedReader).toBeDefined()
		if (!savedReader) throw new Error()
		expect(savedReader.texts).toHaveLength(1)
		expect(savedReader.texts[0]).toEqual(text)
	})

	it('creates a Text with an accent', async () => {
		const accentedContent = "j'avais une bierre"
		const text = await appServices.text.createText(spanish, {
			title,
			content: accentedContent,
		})

		expect(text).toBeDefined()
		expect(text!.title).toEqual(title)
		expect(text!.content).toEqual(accentedContent)

		const savedReader = appServices.reader.getReader(spanish)
		expect(savedReader).toBeDefined()
		if (!savedReader) throw new Error()
		expect(savedReader.texts).toHaveLength(1)
		expect(savedReader.texts[0]).toEqual(text)
	})

	it('creates a Reader and its Text for a Language with no Reader yet', async () => {
		const text = await appServices.text.createText(french, { title, content })

		expect(text.title).toEqual(title)
		expect(appServices.reader.getReader(french)?.texts.map((saved) => saved.title)).toEqual([title])
	})

	it('rejects empty title or content through domain validation', async () => {
		await expect(appServices.text.createText(spanish, { title: '', content })).rejects.toThrow(
			'Invalid text title',
		)

		await expect(appServices.text.createText(spanish, { title, content: '' })).rejects.toThrow(
			'Invalid text content',
		)
	})

	it('loads a Text', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })

		const text = await appServices.text.getText(spanish, newText!.id)

		expect(text!.words[0].name).toEqual(content.split(' ')[0])
		expect(text!.words).toHaveLength(5)
	})

	it('gets the Reader with its Texts', async () => {
		appServices.text.createText(spanish, { title, content })

		const title2 = 'another title'
		appServices.text.createText(spanish, { title: title2, content: 'other stuff' })

		const retrievedReader = appServices.reader.getReader(spanish)!

		expect(retrievedReader.texts.length).toEqual(2)
		expect(retrievedReader.texts[0].title).toEqual(title)
		expect(retrievedReader.texts[1].title).toEqual(title2)
	})

	it('starts a new Text as not Completed', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		const text = (await appServices.text.getText(spanish, newText.id))!

		expect(text.completed).toEqual(false)
		expect(text.completionCount).toEqual(0)
		expect(text.firstCompletedAt).toBeUndefined()
		expect(text.lastCompletedAt).toBeUndefined()
	})

	it('returns undefined when getting a missing Text or a Text for a missing Reader', async () => {
		expect(await appServices.text.getText(spanish, 'missing')).toBeUndefined()
		expect(await appServices.text.getText(french, 'missing')).toBeUndefined()
	})

	it('parses words from Text content', async () => {
		const content = 'Hello, world! This is a test.'
		const text = await appServices.text.createText(spanish, { title, content })

		const reader = appServices.reader.getReader(spanish)!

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

	it('handles contractions', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'contract',
			content: "j'avais une bierre",
		})
		const textWords = text.words.map((w) => w.name)
		expect(textWords).toEqual(["j'avais", ' ', 'une', ' ', 'bierre'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(3)
		expect(reader.words.map((w) => w.name)).toContain("j'avais")
	})

	it('handles newline-only content', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'newlines',
			content: '\n\n\n',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['\n', '\n', '\n'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles accented characters', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'accented',
			content: 'café naïve résumé',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['café', ' ', 'naïve', ' ', 'résumé'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles emoji characters', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'emojis',
			content: '🌟 Star power 🚀',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['🌟', ' ', 'Star', ' ', 'power', ' ', '🚀'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles mixed punctuation patterns', async () => {
		const text = await appServices.text.createText(spanish, {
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

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(5)
	})

	it('handles complex punctuation', async () => {
		const text = await appServices.text.createText(spanish, {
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

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(6)
	})

	it('handles special characters', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'special',
			content: '@user #tag $100 %50',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['@user', ' ', '#tag', ' ', '$100', ' ', '%50'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles contractions with apostrophes', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'contractions',
			content: "don't can't won't",
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(["don't", ' ', "can't", ' ', "won't"])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles numbers mixed with text', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'numbers',
			content: '123numbers456 abc123',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['123numbers456', ' ', 'abc123'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(0)
	})

	it('handles hyphenated words', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'hyphenated',
			content: 'word-together state-of-the-art',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['word-together', ' ', 'state-of-the-art'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles colons and spaces', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'colon spaces',
			content: 'Word: Another: thing',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['Word', ':', ' ', 'Another', ':', ' ', 'thing'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(3)
	})

	it('handles multiple consecutive spaces', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'multiple spaces',
			content: 'Hello  world',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['Hello', ' ', ' ', 'world'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles mixed unicode and punctuation', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'mixed unicode',
			content: 'café, naïve!',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['café', ',', ' ', 'naïve', '!'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(2)
	})

	it('handles currency symbols', async () => {
		const text = await appServices.text.createText(spanish, {
			title: 'currency',
			content: '$100 €200 ¥300',
		})
		const words = text.words.map((w) => w.name)
		expect(words).toEqual(['$100', ' ', '€200', ' ', '¥300'])

		const reader = (await appServices.reader.getReader(spanish))!
		expect(reader.words).toHaveLength(0)
	})
})
