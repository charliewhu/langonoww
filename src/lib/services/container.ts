import * as dictionary from './dictionary'
import type { IDictionaryRepository, IUnitOfWork } from './ports'
import * as reader from './reader'
import * as text from './text'
import * as word from './word'

export function createServices({
	uow,
	dictionaries,
}: {
	uow: IUnitOfWork
	dictionaries: IDictionaryRepository
}) {
	return {
		reader: reader.createReaderService(uow),
		text: text.createTextService(uow),
		word: word.createWordService(uow),
		dictionary: dictionary.createDictionaryService(dictionaries),
	}
}

export type Services = ReturnType<typeof createServices>
