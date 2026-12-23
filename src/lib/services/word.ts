import type * as domain from '#lib/domain'
import type { IUnitOfWork } from '#lib/services/ports'
import * as errors from '#lib/services/errors'
import * as reader from '#lib/services/reader'

function getRequiredWord(currentReader: domain.Reader, id: string) {
	const word = currentReader.words.find((w) => w.id === id)
	if (!word) throw new errors.NotFoundError('Word')

	return word
}

export function createWordService(uow: IUnitOfWork, user: domain.User) {
	const readers = reader.createReaderService(uow, user)

	async function getWord(language: domain.Language, id: string) {
		const currentReader = readers.getReader(language)

		return currentReader?.words.find((w) => w.id === id)
	}

	async function getWords(language: domain.Language) {
		const currentReader = readers.getReader(language)
		if (!currentReader) return []

		return currentReader.words
	}

	async function getKnownWords(language: domain.Language) {
		return (await getWords(language)).filter((w) => w.status === 'known')
	}

	async function markWord(
		language: domain.Language,
		id: string,
		mark: (word: domain.Word) => void,
	) {
		await uow.execute(async (uow) => {
			const currentReader = reader.getRequiredReader(uow, user, language)

			mark(getRequiredWord(currentReader, id))
			uow.readers.save(currentReader)
		})
	}

	return {
		getWord,
		getWords,
		getKnownWords,

		async getKnownWordsCount(language: domain.Language) {
			const words = await getKnownWords(language)
			return words.length
		},

		async getDifficultWordsCount(language: domain.Language) {
			const words = await getWords(language)
			return words.filter((w) => w.status === 'difficult').length
		},

		async markWordDifficult(language: domain.Language, id: string) {
			await markWord(language, id, (word) => word.markAsDifficult())
		},

		async markWordKnown(language: domain.Language, id: string) {
			await markWord(language, id, (word) => word.markAsKnown())
		},

		async markWordUnknown(language: domain.Language, id: string) {
			await markWord(language, id, (word) => word.markAsUnknown())
		},
	}
}
