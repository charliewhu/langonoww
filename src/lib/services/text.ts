import type * as domain from '#lib/domain'
import type { IUnitOfWork } from './ports'
import { NotFoundError } from './errors'
import { createReaderService, getRequiredReader } from './reader'

export interface TextCompletionSummary {
	readonly newlyKnownCount: number
	readonly newlyKnownWords: readonly domain.Word[]
	readonly remainingDifficultCount: number
	readonly unfamiliarPercentage: number
}

export function getTextUnfamiliarStats(text: domain.Text) {
	const wordOccurrences = text.words.filter(({ word }) => word)
	if (wordOccurrences.length === 0) {
		return { unfamiliarCount: 0, unfamiliarPercentage: 0 }
	}
	const unfamiliarCount = wordOccurrences.filter(({ word }) => word!.status !== 'known').length

	return {
		unfamiliarCount,
		unfamiliarPercentage: Math.round((unfamiliarCount / wordOccurrences.length) * 100),
	}
}

export function buildTextCompletionSummary(text: domain.Text) {
	const wordsById = new Map<string, domain.Word>()
	for (const { word } of text.words) {
		if (word && !wordsById.has(word.id)) wordsById.set(word.id, word)
	}
	const newlyKnownWords = text.lastNewlyKnownWordIds.flatMap((id) => {
		const word = wordsById.get(id)
		return word ? [word] : []
	})

	return {
		newlyKnownCount: newlyKnownWords.length,
		newlyKnownWords,
		remainingDifficultCount: Array.from(wordsById.values()).filter(
			(word) => word.status === 'difficult',
		).length,
		unfamiliarPercentage: getTextUnfamiliarStats(text).unfamiliarPercentage,
	}
}

export function createTextService(uow: IUnitOfWork) {
	const readers = createReaderService(uow)

	async function getText(readerId: string, id: string) {
		const reader = readers.getReader(readerId)

		return reader?.texts.find((t) => t.id === id)
	}

	return {
		getText,

		async getTextCompletionSummary(readerId: string, id: string) {
			const text = await getText(readerId, id)
			if (!text) return undefined

			return buildTextCompletionSummary(text)
		},

		async completeText(readerId: string, id: string) {
			return uow.execute(async (uow) => {
				const reader = getRequiredReader(uow, readerId)

				const text = reader.texts.find((t) => t.id === id)
				if (!text) throw new NotFoundError('Text')

				text.complete()
				const summary = buildTextCompletionSummary(text)

				uow.readers.save(reader)
				return summary
			})
		},

		async createText(id: string, payload: Parameters<domain.Reader['addText']>[0]) {
			const text = await uow.execute(async (uow) => {
				const reader = getRequiredReader(uow, id)

				const text = reader.addText(payload)

				uow.readers.save(reader)
				return text
			})

			return text
		},
	}
}
