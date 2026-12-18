export type { IDictionaryRepository, IReaderRepository, IUnitOfWork } from './ports'
export { createServices, type Services } from './container'
export { createDictionaryService } from './dictionary'
export { NotFoundError, type NotFoundEntity } from './errors'
export {
	buildTextCompletionSummary,
	getTextUnfamiliarStats,
	type TextCompletionSummary,
} from './readModels'
export { createReaderService } from './reader'
export { createTextService } from './text'
export { createWordService } from './word'
