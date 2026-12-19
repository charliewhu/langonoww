import { createDictionaryService } from './dictionary'
import type { IDictionaryRepository, IUnitOfWork } from './ports'
import { createReaderService } from './reader'
import { createTextService } from './text'
import { createWordService } from './word'

export function createServices({
	uow,
	dictionaries,
}: {
	uow: IUnitOfWork
	dictionaries: IDictionaryRepository
}) {
	return {
		reader: createReaderService(uow),
		text: createTextService(uow),
		word: createWordService(uow),
		dictionary: createDictionaryService(dictionaries),
	}
}

export type Services = ReturnType<typeof createServices>
