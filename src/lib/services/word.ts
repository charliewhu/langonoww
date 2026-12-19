import type * as domain from '#lib/domain'
import type { IUnitOfWork } from '#lib/services/ports'
import * as errors from '#lib/services/errors'
import * as reader from '#lib/services/reader'

function getRequiredWord(currentReader: domain.Reader, id: string) {
	const word = currentReader.words.find((w) => w.id === id)
	if (!word) throw new errors.NotFoundError('Word')

	return word
}

export function createWordService(uow: IUnitOfWork) {
	async function getWord(readerId: string, id: string) {
		const currentReader = uow.readers.get(readerId)

		return currentReader?.words.find((w) => w.id === id)
	}

	async function getWords(readerId: string) {
		const currentReader = uow.readers.get(readerId)
		if (!currentReader) return []

		return currentReader.words
	}

	async function getKnownWords(readerId: string) {
		return (await getWords(readerId)).filter((w) => w.status === 'known')
	}

	async function markWord(readerId: string, id: string, mark: (word: domain.Word) => void) {
		await uow.execute(async (uow) => {
			const currentReader = reader.getRequiredReader(uow, readerId)

			mark(getRequiredWord(currentReader, id))
			uow.readers.save(currentReader)
		})
	}

	return {
		getWord,
		getWords,
		getKnownWords,

		async getKnownWordsCount(readerId: string) {
			const words = await getKnownWords(readerId)
			return words.length
		},

		async getDifficultWordsCount(readerId: string) {
			const words = await getWords(readerId)
			return words.filter((w) => w.status === 'difficult').length
		},

		async markWordDifficult(readerId: string, id: string) {
			await markWord(readerId, id, (word) => word.markAsDifficult())
		},

		async markWordKnown(readerId: string, id: string) {
			await markWord(readerId, id, (word) => word.markAsKnown())
		},

		async markWordUnknown(readerId: string, id: string) {
			await markWord(readerId, id, (word) => word.markAsUnknown())
		},
	}
}
