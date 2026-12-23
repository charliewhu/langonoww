import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('Reader', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const french = new domain.Language({ code: 'fr', name: 'French' })

	let appServices: services.Services
	let store: ReturnType<typeof createTestServices>['store']

	beforeEach(() => {
		;({ services: appServices, store } = createTestServices())
	})

	it('returns undefined for a missing Reader until it is ensured', async () => {
		store.delRow('readers', '1:es')

		expect(appServices.reader.getReader(spanish)).toBeUndefined()

		await appServices.reader.ensureReader(spanish)

		expect(appServices.reader.getReader(spanish)).toBeDefined()
	})

	describe('language isolation', () => {
		it('keeps Words, statuses, and Seen counts independent per Language', async () => {
			const spanishText = await appServices.text.createText(spanish, {
				title: 'es',
				content: 'hola hola',
			})
			await appServices.text.createText(french, { title: 'fr', content: 'hola' })

			const spanishWord = (await appServices.word.getWords(spanish))[0]
			const frenchWord = (await appServices.word.getWords(french))[0]
			expect(spanishWord.name).toEqual('hola')
			expect(frenchWord.name).toEqual('hola')
			expect(spanishWord.id).not.toEqual(frenchWord.id)

			await appServices.word.markWordKnown(spanish, spanishWord.id)
			await appServices.text.completeText(spanish, spanishText.id)
			await appServices.word.markWordDifficult(french, frenchWord.id)

			expect(await appServices.word.getKnownWordsCount(spanish)).toEqual(1)
			expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(0)
			expect(await appServices.word.getKnownWordsCount(french)).toEqual(0)
			expect(await appServices.word.getDifficultWordsCount(french)).toEqual(1)

			const spanishWords = await appServices.word.getWords(spanish)
			const frenchWords = await appServices.word.getWords(french)
			expect(spanishWords.map((word) => [word.id, word.status, word.seenCount])).toEqual([
				[spanishWord.id, 'known', 3],
			])
			expect(frenchWords.map((word) => [word.id, word.status, word.seenCount])).toEqual([
				[frenchWord.id, 'difficult', 1],
			])
		})
	})
})
