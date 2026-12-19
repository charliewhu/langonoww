import type * as domain from '#lib/domain'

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
