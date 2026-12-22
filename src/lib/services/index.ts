export type { IDictionaryRepository, IReaderRepository, IUnitOfWork } from '#lib/services/ports'
export { createServices, type Services } from '#lib/services/container'
export { createDictionaryService } from '#lib/services/dictionary'
export { NotFoundError, type NotFoundEntity } from '#lib/services/errors'
export { createReaderService } from '#lib/services/reader'
export {
	buildTextCompletionSummary,
	createTextService,
	getTextUnfamiliarStats,
	type TextCompletionSummary,
} from '#lib/services/text'
export {
	createUnitOfWork,
	type TransactionCapability,
	type UnitOfWorkDependencies,
} from '#lib/services/unitOfWork'
export { createWordService } from '#lib/services/word'
