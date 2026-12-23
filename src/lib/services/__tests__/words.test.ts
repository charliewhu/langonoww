import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('words', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const french = new domain.Language({ code: 'fr', name: 'French' })
	const title = 'title'
	const content = 'New text content'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('retrieves the Reader word list', async () => {
		await appServices.text.createText(spanish, { title, content })

		const words = await appServices.word.getWords(spanish)

		expect(words).toHaveLength(content.split(' ').length)
	})

	it('creates Words for a Text', async () => {
		await appServices.text.createText(spanish, { title, content: 'Hello world' })

		const savedReader = appServices.reader.getReader(spanish)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(2)
		expect(savedReader.words[0].name).toEqual('hello')
		expect(savedReader.words[1].name).toEqual('world')
		expect(savedReader.words[0].status).toEqual('unknown')
		expect(savedReader.words[1].status).toEqual('unknown')
	})

	it('does not create duplicate Words', async () => {
		await appServices.text.createText(spanish, { title, content: 'Hello hello' })
		const savedReader = appServices.reader.getReader(spanish)

		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(1)
		expect(savedReader.words[0].name).toEqual('hello')
	})

	it('does not add punctuation to Words', async () => {
		await appServices.text.createText(spanish, { title, content: "hello ' world" })

		const savedReader = appServices.reader.getReader(spanish)
		expect(savedReader?.words.map((w) => w.name)).toEqual(['hello', 'world'])
	})

	it('does not duplicate Words across Texts', async () => {
		await appServices.text.createText(spanish, { title: 'text1', content: 'hello world' })
		await appServices.text.createText(spanish, { title: 'text2', content: 'hello there' })

		const savedReader = appServices.reader.getReader(spanish)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(3)
		expect(savedReader.words.map((w) => w.name)).toEqual(['hello', 'world', 'there'])
	})

	it('returns undefined for a missing Word or missing Reader', async () => {
		const newText = await appServices.text.createText(spanish, { title, content: 'hola' })
		const wordId = newText.words[0].word!.id

		expect(await appServices.word.getWord(spanish, wordId)).toBeDefined()
		expect(await appServices.word.getWord(spanish, 'missing')).toBeUndefined()
		expect(await appServices.word.getWord(french, wordId)).toBeUndefined()
	})

	it('returns empty collections and zero counts for a missing Reader', async () => {
		expect(await appServices.word.getWords(french)).toEqual([])
		expect(await appServices.word.getKnownWords(french)).toEqual([])
		expect(await appServices.word.getKnownWordsCount(french)).toEqual(0)
		expect(await appServices.word.getDifficultWordsCount(french)).toEqual(0)
	})
})
