import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import { buildTextCompletionSummary, getTextUnfamiliarStats } from './readModels'

function createReaderWithText(content: string) {
	const reader = domain.Reader.create({
		user: domain.User.reconstitute({ id: '1' }),
		language: new domain.Language({ code: 'es', name: 'Spanish' }),
	})
	const text = reader.addText({ title: 'title', content })
	return { reader, text }
}

describe('read models', () => {
	it('computes unfamiliar stats from Text word statuses', () => {
		const { reader, text } = createReaderWithText('uno dos dos tres')
		const word = (name: string) => reader.words.find((item) => item.name === name)!
		word('uno').markAsKnown()
		word('dos').markAsDifficult()

		expect(getTextUnfamiliarStats(text)).toEqual({
			unfamiliarCount: 3,
			unfamiliarPercentage: 75,
		})
	})

	it('builds a completion summary from historical newly known words and live statuses', () => {
		const { reader, text } = createReaderWithText('uno dos dos tres')
		const word = (name: string) => reader.words.find((item) => item.name === name)!
		word('uno').markAsKnown()
		word('dos').markAsDifficult()
		text.complete()

		const summary = buildTextCompletionSummary(text)

		expect(summary.newlyKnownCount).toEqual(1)
		expect(summary.newlyKnownWords.map((item) => item.name)).toEqual(['tres'])
		expect(summary.remainingDifficultCount).toEqual(1)
		expect(summary.unfamiliarPercentage).toEqual(50)
	})
})
