import * as dictionary from '#lib/services/dictionary'
import type { IDictionaryRepository, IUnitOfWork } from '#lib/services/ports'
import * as reader from '#lib/services/reader'
import * as text from '#lib/services/text'
import * as word from '#lib/services/word'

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
