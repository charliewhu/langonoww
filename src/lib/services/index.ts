import * as domain from '#lib/domain'

export interface IRepository<T> {
	get(id: string): T | undefined
	save(entity: T): void
}

export interface IUnitOfWork {
	readers: IRepository<domain.Reader>
	execute<T>(work: (uow: IUnitOfWork) => Promise<T>): Promise<T>
	commit(): Promise<void>
}

// Getters

export function getReader(uow: IUnitOfWork, id: string) {
	const reader = uow.readers.get(id)
	if (!reader) throw new Error('Reader not found')

	return reader
}

export async function getText(uow: IUnitOfWork, id: string) {
	const reader = uow.readers.get('1') // TODO: more than one reader
	// if (!reader) throw new Error('Reader not found')

	const text = reader!.texts.find((t) => t.id == id)
	// if (!text) throw new Error('Text not found')

	return text
}

export async function getTextCompletionOutcome(uow: IUnitOfWork, id: string) {
	const text = await getText(uow, id)
	if (!text) throw new Error('Text not found')

	return text.lastCompletionOutcome
}

export async function getKnownWords(uow: IUnitOfWork) {
	return (await getWords(uow)).filter((w) => w.status === 'known')
}

export async function getWords(uow: IUnitOfWork) {
	const reader = uow.readers.get('1')
	if (!reader) return []

	return reader.words
}

// Aggregations / Summaries

export async function getKnownWordsCount(uow: IUnitOfWork) {
	const words = await getKnownWords(uow)
	return words.length
}

export async function getDifficultWordsCount(uow: IUnitOfWork) {
	const reader = uow.readers.get('1')
	if (!reader) return 0

	return reader.words.filter((w) => w.status === 'difficult').length
}

// Commands

function getWord(reader: domain.Reader, id: string) {
	const word = reader.words.find((w) => w.id === id)
	if (!word) throw new Error('Word not found')

	return word
}

export async function markWordDifficult(uow: IUnitOfWork, id: string) {
	await uow.execute(async (uow) => {
		const reader = getReader(uow, '1')

		getWord(reader, id).markAsDifficult()
		uow.readers.save(reader)
		await uow.commit()
	})
}

export async function markWordKnown(uow: IUnitOfWork, id: string) {
	await uow.execute(async (uow) => {
		const reader = getReader(uow, '1')

		getWord(reader, id).markAsKnown()
		uow.readers.save(reader)
		await uow.commit()
	})
}

export async function markWordUnknown(uow: IUnitOfWork, id: string) {
	await uow.execute(async (uow) => {
		const reader = getReader(uow, '1')

		getWord(reader, id).markAsUnknown()
		uow.readers.save(reader)
		await uow.commit()
	})
}

export async function completeText(uow: IUnitOfWork, id: string) {
	return uow.execute(async (uow) => {
		const reader = getReader(uow, '1')

		const text = reader.texts.find((t) => t.id === id)
		if (!text) throw new Error('Cant find text')

		const outcome = text.complete()

		uow.readers.save(reader)
		await uow.commit()
		return outcome
	})
}

// Creators

export async function createText(
	uow: IUnitOfWork,
	id: string,
	payload: Parameters<domain.Reader['addText']>[0],
) {
	if (payload.title === '' || payload.content === '') {
		// TODO: use validator
		throw new Error('Cant be empty')
	}

	const text = await uow.execute(async (uow) => {
		const reader = uow.readers.get(id)
		if (!reader) {
			throw new Error(`No item with id: ${id}`)
		}

		const text = reader.addText(payload)

		uow.readers.save(reader)
		await uow.commit()
		return text
	})

	return text
}
