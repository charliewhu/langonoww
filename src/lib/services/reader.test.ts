import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('Reader', () => {
	const readerId = '1:es'

	let appServices: services.Services
	let uow: ReturnType<typeof createTestServices>['uow']

	beforeEach(() => {
		;({ services: appServices, uow } = createTestServices())
	})

	it('returns undefined for a missing Reader', () => {
		expect(appServices.reader.getReader('missing')).toBeUndefined()
	})

	describe('language isolation', () => {
		it('keeps Words, statuses, and Seen counts independent per Language', async () => {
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
})
