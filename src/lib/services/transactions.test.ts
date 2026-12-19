import { beforeEach, describe, expect, it } from 'vitest'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('transactions', () => {
	const readerId = '1:es'
	const title = 'title'
	const content = 'hola'

	let appServices: services.Services
	let uow: ReturnType<typeof createTestServices>['uow']

	beforeEach(() => {
		;({ services: appServices, uow } = createTestServices())
	})

	it('rolls back Word changes when a command fails before saving', async () => {
		const newText = await appServices.text.createText(readerId, { title, content })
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
		const newText = await appServices.text.createText(readerId, { title, content })
		const wordId = newText.words[0].word!.id

		await appServices.word.markWordKnown(readerId, wordId)

		const words = await appServices.word.getWords(readerId)
		expect(words.find((word) => word.id === wordId)?.status).toEqual('known')
	})
})
