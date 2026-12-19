import type * as domain from '#lib/domain'
import type { IUnitOfWork } from './ports'
import { NotFoundError } from './errors'
import { getRequiredReader } from './reader'

function getRequiredWord(reader: domain.Reader, id: string) {
	const word = reader.words.find((w) => w.id === id)
	if (!word) throw new NotFoundError('Word')

	return word
}

export function createWordService(uow: IUnitOfWork) {
	async function getWord(readerId: string, id: string) {
		const reader = uow.readers.get(readerId)

		return reader?.words.find((w) => w.id === id)
	}

	async function getWords(readerId: string) {
		const reader = uow.readers.get(readerId)
		if (!reader) return []

		return reader.words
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
				const reader = getRequiredReader(uow, readerId)

				getRequiredWord(reader, id).markAsDifficult()
				uow.readers.save(reader)
			})
		},

		async markWordKnown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const reader = getRequiredReader(uow, readerId)

				getRequiredWord(reader, id).markAsKnown()
				uow.readers.save(reader)
			})
		},

		async markWordUnknown(readerId: string, id: string) {
			await uow.execute(async (uow) => {
				const reader = getRequiredReader(uow, readerId)

				getRequiredWord(reader, id).markAsUnknown()
				uow.readers.save(reader)
			})
		},
	}
}
