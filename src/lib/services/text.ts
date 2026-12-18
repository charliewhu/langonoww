import type * as domain from '#lib/domain'
import type { IUnitOfWork } from './ports'
import { NotFoundError } from './errors'
import { buildTextCompletionSummary } from './readModels'
import { createReaderService, getRequiredReader } from './reader'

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
