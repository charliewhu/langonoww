import type * as domain from '#lib/domain'
import type { IUnitOfWork } from '#lib/services/ports'
import * as errors from '#lib/services/errors'
import * as readModels from '#lib/services/readModels'
import * as reader from '#lib/services/reader'

export function createTextService(uow: IUnitOfWork) {
	const readers = reader.createReaderService(uow)

	async function getText(readerId: string, id: string) {
		const currentReader = readers.getReader(readerId)

		return currentReader?.texts.find((t) => t.id === id)
	}

	return {
		getText,

		async getTextCompletionSummary(readerId: string, id: string) {
			const text = await getText(readerId, id)
			if (!text) return undefined

			return readModels.buildTextCompletionSummary(text)
		},

		async completeText(readerId: string, id: string) {
			return uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, readerId)

				const text = currentReader.texts.find((t) => t.id === id)
				if (!text) throw new errors.NotFoundError('Text')

				text.complete()
				const summary = readModels.buildTextCompletionSummary(text)

				uow.readers.save(currentReader)
				return summary
			})
		},

		async createText(id: string, payload: Parameters<domain.Reader['addText']>[0]) {
			const text = await uow.execute(async (uow) => {
				const currentReader = reader.getRequiredReader(uow, id)

				const text = currentReader.addText(payload)

				uow.readers.save(currentReader)
				return text
			})

			return text
		},
	}
}
