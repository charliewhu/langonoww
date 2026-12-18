import type * as domain from '#lib/domain'
import type { IUnitOfWork } from './ports'
import { createReaderService } from './reader'

function getWord(reader: domain.Reader, id: string) {
	const word = reader.words.find((w) => w.id === id)
	if (!word) throw new Error('Word not found')

	return word
}

export function createWordService(uow: IUnitOfWork) {
	async function getWords(readerId: string) {
		const reader = uow.readers.get(readerId)
		if (!reader) return []

		return reader.words
	}

	async function getKnownWords(readerId: string) {
		return (await getWords(readerId)).filter((w) => w.status === 'known')
	}

	return {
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
				const reader = createReaderService(uow).getReader(readerId)

				getWord(reader, id).markAsDifficult()
				uow.readers.save(reader)
			})
		},

		async markWordKnown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const reader = createReaderService(uow).getReader(readerId)

				getWord(reader, id).markAsKnown()
				uow.readers.save(reader)
			})
		},

		async markWordUnknown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const reader = createReaderService(uow).getReader(readerId)

				getWord(reader, id).markAsUnknown()
				uow.readers.save(reader)
			})
		},
	}
}
