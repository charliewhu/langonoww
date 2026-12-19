import type * as domain from '#lib/domain'
import type { IUnitOfWork } from './ports'
import * as errors from './errors'
import * as reader from './reader'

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
			await uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, readerId)

				getRequiredWord(currentReader, id).markAsDifficult()
				uow.readers.save(currentReader)
			})
		},

		async markWordKnown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, readerId)

				getRequiredWord(currentReader, id).markAsKnown()
				uow.readers.save(currentReader)
			})
		},

		async markWordUnknown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, readerId)

				getRequiredWord(currentReader, id).markAsUnknown()
				uow.readers.save(currentReader)
			})
		},
	}
}
