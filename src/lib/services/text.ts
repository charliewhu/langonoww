import type * as domain from '#lib/domain'
import type { IUnitOfWork } from '#lib/services/ports'
import * as errors from '#lib/services/errors'
import * as reader from '#lib/services/reader'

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

export function createTextService(uow: IUnitOfWork, user: domain.User) {
	const readers = reader.createReaderService(uow, user)

	async function getText(language: domain.Language, id: string) {
		const currentReader = readers.getReader(language)

		return currentReader?.texts.find((t) => t.id === id)
	}

	return {
		getText,

		async getTextCompletionSummary(language: domain.Language, id: string) {
			const text = await getText(language, id)
			if (!text) return undefined

			return buildTextCompletionSummary(text)
		},

		async completeText(language: domain.Language, id: string) {
			return uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, user, language)

				const text = currentReader.texts.find((t) => t.id === id)
				if (!text) throw new errors.NotFoundError('Text')

				text.complete()
				const summary = buildTextCompletionSummary(text)

				uow.readers.save(currentReader)
				return summary
			})
		},

		async createText(language: domain.Language, payload: Parameters<domain.Reader['addText']>[0]) {
			const text = await uow.execute(async (uow) => {
				const currentReader = reader.getOrCreateReader(uow, user, language)

				const text = currentReader.addText(payload)

				uow.readers.save(currentReader)
				return text
			})

			return text
		},
	}
}
