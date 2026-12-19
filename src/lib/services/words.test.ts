import { beforeEach, describe, expect, it } from 'vitest'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('words', () => {
	const readerId = '1:es'
	const title = 'title'
	const content = 'New text content'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('retrieves the Reader word list', async () => {
		await appServices.text.createText(readerId, { title, content })

		const words = await appServices.word.getWords(readerId)

		expect(words).toHaveLength(content.split(' ').length)
	})

	it('creates Words for a Text', async () => {
		await appServices.text.createText(readerId, { title, content: 'Hello world' })

		const savedReader = appServices.reader.getReader(readerId)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(2)
		expect(savedReader.words[0].name).toEqual('hello')
		expect(savedReader.words[1].name).toEqual('world')
		expect(savedReader.words[0].status).toEqual('unknown')
		expect(savedReader.words[1].status).toEqual('unknown')
	})

	it('does not create duplicate Words', async () => {
		await appServices.text.createText(readerId, { title, content: 'Hello hello' })
		const savedReader = appServices.reader.getReader(readerId)

		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(1)
		expect(savedReader.words[0].name).toEqual('hello')
	})

	it('does not add punctuation to Words', async () => {
		await appServices.text.createText(readerId, { title, content: "hello ' world" })

		const savedReader = appServices.reader.getReader(readerId)
		expect(savedReader?.words.map((w) => w.name)).toEqual(['hello', 'world'])
	})

	it('does not duplicate Words across Texts', async () => {
		await appServices.text.createText(readerId, { title: 'text1', content: 'hello world' })
		await appServices.text.createText(readerId, { title: 'text2', content: 'hello there' })

		const savedReader = appServices.reader.getReader(readerId)
		if (!savedReader) throw new Error()
		expect(savedReader.words.length).toEqual(3)
		expect(savedReader.words.map((w) => w.name)).toEqual(['hello', 'world', 'there'])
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
