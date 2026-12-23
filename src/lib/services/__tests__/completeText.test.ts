import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createTestServices } from '#lib/test-utils/services'

describe('complete text', () => {
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	const french = new domain.Language({ code: 'fr', name: 'French' })
	const title = 'title'
	const content = 'New text content'

	let appServices: services.Services

	beforeEach(() => {
		;({ services: appServices } = createTestServices())
	})

	it('marks a Text as complete', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })

		await appServices.text.completeText(spanish, newText!.id)

		const completed = (await appServices.text.getText(spanish, newText.id))!
		expect(
			completed.words.filter((w) => w.word).every((w) => w.word?.status == 'known'),
		).toBeTruthy()
	})

	it('does not override Difficult Words', async () => {
		const newText = await appServices.text.createText(spanish, { title, content })
		await appServices.word.markWordDifficult(spanish, newText.words[0].word!.id)

		expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(1)

		await appServices.text.completeText(spanish, newText.id)

		expect(await appServices.word.getDifficultWordsCount(spanish)).toEqual(1)
	})

	it('records completion state and persists it', async () => {
		vi.useFakeTimers()
		try {
			vi.setSystemTime(new Date('2026-02-01T09:00:00.000Z'))
			const newText = await appServices.text.createText(spanish, {
				title,
				content: 'hola',
			})

			await appServices.text.completeText(spanish, newText.id)

			const loaded = await appServices.text.getText(spanish, newText.id)
			expect(loaded!.completed).toEqual(true)
			expect(loaded!.completionCount).toEqual(1)
			expect(loaded!.firstCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
			expect(loaded!.lastCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
		} finally {
			vi.useRealTimers()
		}
	})

	it('keeps first completion timestamp, updates last and increments count on re-completion', async () => {
		vi.useFakeTimers()
		try {
			vi.setSystemTime(new Date('2026-02-01T09:00:00.000Z'))
			const newText = await appServices.text.createText(spanish, {
				title,
				content: 'repeat repeat',
			})

			await appServices.text.completeText(spanish, newText.id)
			vi.setSystemTime(new Date('2026-02-05T18:00:00.000Z'))
			await appServices.text.completeText(spanish, newText.id)

			const loaded = await appServices.text.getText(spanish, newText.id)
			expect(loaded!.completed).toEqual(true)
			expect(loaded!.firstCompletedAt).toEqual(Date.parse('2026-02-01T09:00:00.000Z'))
			expect(loaded!.lastCompletedAt).toEqual(Date.parse('2026-02-05T18:00:00.000Z'))
			expect(loaded!.completionCount).toEqual(2)
		} finally {
			vi.useRealTimers()
		}
	})

	it('keeps a Text Completed after Word status changes', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'new content',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.text.completeText(spanish, newText.id)

		await appServices.word.markWordDifficult(spanish, word('new').id)
		let loaded = (await appServices.text.getText(spanish, newText.id))!
		expect(loaded.completed).toEqual(true)
		expect(loaded.completionCount).toEqual(1)

		await appServices.word.markWordUnknown(spanish, word('content').id)
		loaded = (await appServices.text.getText(spanish, newText.id))!
		expect(loaded.completed).toEqual(true)
		expect(loaded.completionCount).toEqual(1)
	})

	it('throws a typed NotFoundError when completing a missing Text', async () => {
		await appServices.reader.ensureReader(spanish)
		const error = await appServices.text.completeText(spanish, 'missing').catch((caught) => caught)

		expect(error).toBeInstanceOf(services.NotFoundError)
		expect(error.message).toEqual('Text not found')
	})

	it('throws a typed NotFoundError when completing a Text for a missing Reader', async () => {
		const error = await appServices.text.completeText(french, 'missing').catch((caught) => caught)

		expect(error).toBeInstanceOf(services.NotFoundError)
		expect(error.message).toEqual('Reader not found')
	})

	it('returns the completion summary and persists it for the getter', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'uno dos dos tres, tres tres!',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordKnown(spanish, word('uno').id)
		await appServices.word.markWordDifficult(spanish, word('dos').id)

		const summary = await appServices.text.completeText(spanish, newText.id)

		expect(summary.newlyKnownCount).toEqual(1)
		expect(summary.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(summary.remainingDifficultCount).toEqual(1)
		expect(summary.unfamiliarPercentage).toEqual(33)

		const persisted = (await appServices.text.getTextCompletionSummary(spanish, newText.id))!
		expect(persisted.newlyKnownCount).toEqual(1)
		expect(persisted.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(persisted.remainingDifficultCount).toEqual(1)
		expect(persisted.unfamiliarPercentage).toEqual(33)
	})

	it('returns fresh summaries when re-completing a Text', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'hola amigo',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordDifficult(spanish, word('amigo').id)

		const first = await appServices.text.completeText(spanish, newText.id)
		expect(first.newlyKnownWords.map((w) => w.name)).toEqual(['hola'])

		await appServices.word.markWordUnknown(spanish, word('hola').id)
		await appServices.text.completeText(spanish, newText.id)
		const second = (await appServices.text.getTextCompletionSummary(spanish, newText.id))!

		expect(second.newlyKnownCount).toEqual(1)
		expect(second.newlyKnownWords.map((w) => w.name)).toEqual(['hola'])
		expect(second.remainingDifficultCount).toEqual(1)
		expect(second.unfamiliarPercentage).toEqual(50)
	})

	it('composes historical newly known Words with live Difficult and Unfamiliar stats', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'uno dos dos tres, tres tres!',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordKnown(spanish, word('uno').id)
		await appServices.word.markWordDifficult(spanish, word('dos').id)
		await appServices.text.completeText(spanish, newText.id)

		await appServices.word.markWordUnknown(spanish, word('tres').id)
		const afterReopening = (await appServices.text.getTextCompletionSummary(spanish, newText.id))!
		expect(afterReopening.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(afterReopening.newlyKnownCount).toEqual(1)
		expect(afterReopening.remainingDifficultCount).toEqual(1)
		expect(afterReopening.unfamiliarPercentage).toEqual(83)

		await appServices.word.markWordKnown(spanish, word('dos').id)
		const afterResolvingDifficult = (await appServices.text.getTextCompletionSummary(
			spanish,
			newText.id,
		))!
		expect(afterResolvingDifficult.newlyKnownWords.map((w) => w.name)).toEqual(['tres'])
		expect(afterResolvingDifficult.remainingDifficultCount).toEqual(0)
		expect(afterResolvingDifficult.unfamiliarPercentage).toEqual(50)
	})

	it('returns no newly known Words when every Word is already Known or Difficult', async () => {
		const newText = await appServices.text.createText(spanish, {
			title,
			content: 'uno dos',
		})
		const word = (name: string) => newText.words.find((w) => w.word?.name === name)!.word!
		await appServices.word.markWordKnown(spanish, word('uno').id)
		await appServices.word.markWordDifficult(spanish, word('dos').id)

		const summary = await appServices.text.completeText(spanish, newText.id)

		expect(summary.newlyKnownCount).toEqual(0)
		expect(summary.newlyKnownWords).toEqual([])
		expect(summary.remainingDifficultCount).toEqual(1)
		expect(summary.unfamiliarPercentage).toEqual(50)
	})

	it('returns undefined when getting the completion summary for a missing Text', async () => {
		await expect(
			appServices.text.getTextCompletionSummary(spanish, 'missing'),
		).resolves.toBeUndefined()
	})

	it('returns undefined completion summary for a missing Reader', async () => {
		await expect(
			appServices.text.getTextCompletionSummary(french, 'missing'),
		).resolves.toBeUndefined()
	})
})
