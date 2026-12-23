import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('seen counts', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const title = 'title'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('starts Words at zero when adding a Text', async () => {
		await appServices.text.createText(spanish, { title, content: 'hello hello' })

		for (const word of await appServices.word.getWords(spanish)) {
			expect(word.seenCount).toEqual(0)
		}
	})

	it('marking commands follow the Seen increment rules', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'repeat repeat',
		})
		const wordId = newText.words[0].word!.id
		const seen = async () => (await appServices.word.getWords(spanish))[0].seenCount

		await appServices.word.markWordKnown(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordKnown(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordDifficult(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordDifficult(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordKnown(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordKnown(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordUnknown(spanish, wordId)
		expect(await seen()).toEqual(1)

		await appServices.word.markWordDifficult(spanish, wordId)
		expect(await seen()).toEqual(2)

		await appServices.word.markWordUnknown(spanish, wordId)
		expect(await seen()).toEqual(2)

		await appServices.word.markWordKnown(spanish, wordId)
		expect(await seen()).toEqual(3)
	})

	it('increments Seen counts by occurrence regardless of status when completing a Text', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'hola amigo hola, hola!',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!

		await appServices.word.markWordDifficult(spanish, word('amigo').id)
		await appServices.word.markWordKnown(spanish, word('hola').id)

		await appServices.text.completeText(spanish, newText.id)

		const saved = await appServices.word.getWords(spanish)
		expect(saved.find((w) => w.name === 'hola')!.seenCount).toEqual(4)
		expect(saved.find((w) => w.name === 'hola')!.status).toEqual('known')
		expect(saved.find((w) => w.name === 'amigo')!.seenCount).toEqual(2)
		expect(saved.find((w) => w.name === 'amigo')!.status).toEqual('difficult')
	})

	it('re-completing a Text increments Seen counts again', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'repeat repeat',
		})

		await appServices.text.completeText(spanish, newText.id)
		await appServices.text.completeText(spanish, newText.id)

		expect((await appServices.word.getWords(spanish))[0].seenCount).toEqual(4)
	})

	it('excludes punctuation and whitespace from Seen increments', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'hi, there!\n',
		})

		await appServices.text.completeText(spanish, newText.id)

		const words = await appServices.word.getWords(spanish)
		expect(words.map((w) => [w.name, w.seenCount])).toEqual([
			['hi', 1],
			['there', 1],
		])
	})
})
