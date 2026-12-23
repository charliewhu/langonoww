import { beforeEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('unfamiliar statistics', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const title = 'title'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('counts Unfamiliar Word occurrences and rounds the percentage', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'Hello, hello world! The cat',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordKnown(spanish, word('hello').id)
		await appServices.word.markWordDifficult(spanish, word('world').id)
		await appServices.word.markWordKnown(spanish, word('the').id)

		const updated = (await appServices.text.getText(spanish, newText.id))!
		// Word occurrences: hello (known) x2, world (difficult), the (known), cat (unknown)
		expect(services.getTextUnfamiliarStats(updated)).toEqual({
			unfamiliarCount: 2,
			unfamiliarPercentage: 40,
		})
	})

	it('has zero Unfamiliar count and percentage for a Text with no Words', async () => {
		const text = await appServices.text.createText(spanish, { title, content: '...!?' })

		expect(services.getTextUnfamiliarStats(text)).toEqual({
			unfamiliarCount: 0,
			unfamiliarPercentage: 0,
		})
	})

	it('rounds the Unfamiliar percentage to the nearest whole percent', async () => {
		const text = await appServices.text.createText(spanish, {
			title,
			content: 'one two three',
		})
		const word = (name: string) => text.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordKnown(spanish, word('one').id)
		await appServices.word.markWordKnown(spanish, word('two').id)

		const updated = (await appServices.text.getText(spanish, text.id))!
		expect(services.getTextUnfamiliarStats(updated)).toEqual({
			unfamiliarCount: 1,
			unfamiliarPercentage: 33,
		})
	})

	it('updates live as Word statuses change even after completion', async () => {
		const text = await appServices.text.createText(spanish, { title, content: 'new content' })
		const word = (name: string) => text.words.find((w) => w.name === name)!.word!
		await appServices.text.completeText(spanish, text.id)
		const completed = (await appServices.text.getText(spanish, text.id))!

		expect(services.getTextUnfamiliarStats(completed)).toEqual({
			unfamiliarCount: 0,
			unfamiliarPercentage: 0,
		})

		await appServices.word.markWordDifficult(spanish, word('new').id)
		const afterDifficult = (await appServices.text.getText(spanish, text.id))!

		expect(services.getTextUnfamiliarStats(afterDifficult)).toEqual({
			unfamiliarCount: 1,
			unfamiliarPercentage: 50,
		})
	})
})
