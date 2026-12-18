import type * as domain from '#lib/domain'
import { createDictionaryService } from './dictionary'
import type { IDictionaryRepository, IUnitOfWork } from './ports'
import { createReaderService } from './reader'
import { createTextService } from './text'
import { createWordService } from './word'

export type { IDictionaryRepository, IReaderRepository, IRepository, IUnitOfWork } from './ports'
export { createServices, type Services } from './container'
export { createDictionaryService } from './dictionary'
export { NotFoundError, type NotFoundEntity } from './errors'
export { createReaderService } from './reader'
export {
	buildTextCompletionSummary,
	createTextService,
	getTextUnfamiliarStats,
	type TextCompletionSummary,
} from './text'
export { createWordService } from './word'

// Legacy transitional wrappers. New code should use the injected services from createServices.

export function getReader(uow: IUnitOfWork, id: string) {
	return createReaderService(uow).getReader(id)
}

export async function getText(uow: IUnitOfWork, readerId: string, id: string) {
	return createTextService(uow).getText(readerId, id)
}

export async function getTextCompletionSummary(uow: IUnitOfWork, readerId: string, id: string) {
	return createTextService(uow).getTextCompletionSummary(readerId, id)
}

export async function getKnownWords(uow: IUnitOfWork, readerId: string) {
	return createWordService(uow).getKnownWords(readerId)
}

export async function getWord(uow: IUnitOfWork, readerId: string, id: string) {
	return createWordService(uow).getWord(readerId, id)
}

export async function getWords(uow: IUnitOfWork, readerId: string) {
	return createWordService(uow).getWords(readerId)
}

export function getDictionary(dictionaries: IDictionaryRepository, language: domain.Language) {
	return createDictionaryService(dictionaries).getDictionary(language)
}

export function lookupDictionaryEntries(
	dictionaries: IDictionaryRepository,
	language: domain.Language,
	word: string,
) {
	return createDictionaryService(dictionaries).lookupDictionaryEntries(language, word)
}

export function lookupTranslations(
	dictionaries: IDictionaryRepository,
	language: domain.Language,
	word: string,
) {
	return createDictionaryService(dictionaries).lookupTranslations(language, word)
}

export async function getKnownWordsCount(uow: IUnitOfWork, readerId: string) {
	return createWordService(uow).getKnownWordsCount(readerId)
}

export async function getDifficultWordsCount(uow: IUnitOfWork, readerId: string) {
	return createWordService(uow).getDifficultWordsCount(readerId)
}

export async function markWordDifficult(uow: IUnitOfWork, readerId: string, id: string) {
	return createWordService(uow).markWordDifficult(readerId, id)
}

export async function markWordKnown(uow: IUnitOfWork, readerId: string, id: string) {
	return createWordService(uow).markWordKnown(readerId, id)
}

export async function markWordUnknown(uow: IUnitOfWork, readerId: string, id: string) {
	return createWordService(uow).markWordUnknown(readerId, id)
}

export async function completeText(uow: IUnitOfWork, readerId: string, id: string) {
	return createTextService(uow).completeText(readerId, id)
}

export async function createText(
	uow: IUnitOfWork,
	id: string,
	payload: Parameters<domain.Reader['addText']>[0],
) {
	return createTextService(uow).createText(id, payload)
}
