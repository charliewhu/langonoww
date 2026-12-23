import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('word status', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const french = new domain.Language({ code: 'fr', name: 'French' })
	const title = 'title'
	const content = 'New text content'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	async function expectNotFound(promise: Promise<unknown>, message: string) {
		const error = await promise.catch((caught) => caught)

		expect(error).toBeInstanceOf(services.NotFoundError)
		expect((error as Error).message).toEqual(message)
	}

	it('marks Words as Difficult', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(spanish, wordId)

		const diffWords = await appServices.word.getWords(spanish)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(1)
	})

	it('marks Words as Unknown', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordKnown(spanish, wordId)

		await appServices.word.markWordUnknown(spanish, wordId)

		const words = await appServices.word.getWords(spanish)
		expect(words.find((w) => w.id === wordId)?.status).toEqual('unknown')
		expect(await appServices.word.getKnownWordsCount(spanish)).toEqual(0)
	})

	it('marks duplicate occurrences as one Difficult Word', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'repeat repeat',
		})
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(spanish, wordId)

		const diffWords = await appServices.word.getWords(spanish)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(1)
	})

	it('counts Known Words', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		await appServices.word.markWordKnown(spanish, newText.words[0].word!.id)

		expect(await appServices.word.getKnownWordsCount(spanish)).toEqual(1)
	})

	it('counts Difficult Words', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		await appServices.word.markWordDifficult(spanish, newText.words[0].word!.id)
		await appServices.word.markWordDifficult(spanish, newText.words[2].word!.id)

		expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(2)
	})

	it('keeps the Word status when marking the existing status again', async () => {
		const newText = await appServices.text.createText(spanish, { title, content: 'hello' })
		const wordId = newText.words[0].word!.id
		const status = async () =>
			(await appServices.word.getWords(spanish)).find((w) => w.id === wordId)?.status

		await appServices.word.markWordKnown(spanish, wordId)
		await appServices.word.markWordKnown(spanish, wordId)
		expect(await status()).toEqual('known')

		await appServices.word.markWordDifficult(spanish, wordId)
		await appServices.word.markWordDifficult(spanish, wordId)
		expect(await status()).toEqual('difficult')

		await appServices.word.markWordUnknown(spanish, wordId)
		await appServices.word.markWordUnknown(spanish, wordId)
		expect(await status()).toEqual('unknown')
	})

	it('markWordDifficult throws NotFoundError when the Word is missing', async () => {
		await appServices.reader.ensureReader(spanish)
		await expectNotFound(appServices.word.markWordDifficult(spanish, 'missing'), 'Word not found')
	})

	it('markWordKnown throws NotFoundError when the Word is missing', async () => {
		await appServices.reader.ensureReader(spanish)
		await expectNotFound(appServices.word.markWordKnown(spanish, 'missing'), 'Word not found')
	})

	it('markWordUnknown throws NotFoundError when the Word is missing', async () => {
		await appServices.reader.ensureReader(spanish)
		await expectNotFound(appServices.word.markWordUnknown(spanish, 'missing'), 'Word not found')
	})

	it('markWord commands throw NotFoundError when the Reader is missing', async () => {
		await expectNotFound(appServices.word.markWordDifficult(french, 'missing'), 'Reader not found')
		await expectNotFound(appServices.word.markWordKnown(french, 'missing'), 'Reader not found')
		await expectNotFound(appServices.word.markWordUnknown(french, 'missing'), 'Reader not found')
	})
})
