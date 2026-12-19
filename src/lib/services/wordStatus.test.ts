import { beforeEach, describe, expect, it } from 'vitest'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('word status', () => {
	const readerId = '1:es'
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
		const newText = await appServices.text.createText(readerId, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(readerId, wordId)

		const diffWords = await appServices.word.getWords(readerId)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(1)
	})

	it('marks Words as Unknown', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordKnown(readerId, wordId)

		await appServices.word.markWordUnknown(readerId, wordId)

		const words = await appServices.word.getWords(readerId)
		expect(words.find((w) => w.id === wordId)?.status).toEqual('unknown')
		expect(await appServices.word.getKnownWordsCount(readerId)).toEqual(0)
	})

	it('marks duplicate occurrences as one Difficult Word', async () => {
		const newText = await appServices.text.createText(readerId, {
			title,
			content: 'repeat repeat',
		})
		const wordId = newText.words[0].word!.id
		await appServices.word.markWordDifficult(readerId, wordId)

		const diffWords = await appServices.word.getWords(readerId)
		expect(diffWords.find((w) => w.id === wordId)?.status).toEqual('difficult')
		expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(1)
	})

	it('counts Known Words', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		await appServices.word.markWordKnown(readerId, newText.words[0].word!.id)

		expect(await appServices.word.getKnownWordsCount(readerId)).toEqual(1)
	})

	it('counts Difficult Words', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
		await appServices.word.markWordDifficult(readerId, newText.words[0].word!.id)
		await appServices.word.markWordDifficult(readerId, newText.words[2].word!.id)

		expect(await appServices.word.getDifficultWordsCount(readerId)).toEqual(2)
	})

	it('keeps the Word status when marking the existing status again', async () => {
		const newText = await appServices.text.createText(readerId, { title, content: 'hello' })
		const wordId = newText.words[0].word!.id
		const status = async () =>
			(await appServices.word.getWords(readerId)).find((w) => w.id === wordId)?.status

		await appServices.word.markWordKnown(readerId, wordId)
		await appServices.word.markWordKnown(readerId, wordId)
		expect(await status()).toEqual('known')

		await appServices.word.markWordDifficult(readerId, wordId)
		await appServices.word.markWordDifficult(readerId, wordId)
		expect(await status()).toEqual('difficult')

		await appServices.word.markWordUnknown(readerId, wordId)
		await appServices.word.markWordUnknown(readerId, wordId)
		expect(await status()).toEqual('unknown')
	})

	it('markWordDifficult throws NotFoundError when the Word is missing', async () => {
		await expectNotFound(appServices.word.markWordDifficult(readerId, 'missing'), 'Word not found')
	})

	it('markWordKnown throws NotFoundError when the Word is missing', async () => {
		await expectNotFound(appServices.word.markWordKnown(readerId, 'missing'), 'Word not found')
	})

	it('markWordUnknown throws NotFoundError when the Word is missing', async () => {
		await expectNotFound(appServices.word.markWordUnknown(readerId, 'missing'), 'Word not found')
	})

	it('markWord commands throw NotFoundError when the Reader is missing', async () => {
		await expectNotFound(
			appServices.word.markWordDifficult('missing', 'missing'),
			'Reader not found',
		)
		await expectNotFound(appServices.word.markWordKnown('missing', 'missing'), 'Reader not found')
		await expectNotFound(appServices.word.markWordUnknown('missing', 'missing'), 'Reader not found')
	})
})
