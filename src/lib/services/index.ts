export type { IDictionaryRepository, IReaderRepository, IUnitOfWork } from '#lib/services/ports'
export { createServices, type Services } from '#lib/services/container'
export { createDictionaryService } from '#lib/services/dictionary'
export { NotFoundError, type NotFoundEntity } from '#lib/services/errors'
export {
	buildTextCompletionSummary,
	getTextUnfamiliarStats,
	type TextCompletionSummary,
} from '#lib/services/readModels'
export { createReaderService } from '#lib/services/reader'
export { createTextService } from '#lib/services/text'
export { createWordService } from '#lib/services/word'
