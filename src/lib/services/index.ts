export type {
	DictionaryLoadStatus,
	IDictionaryRepository,
	IReaderRepository,
	ISyncStatus,
	IUnitOfWork,
	SyncStatus,
} from '#lib/services/ports'
export { createServices, type Services } from '#lib/services/container'
export { createDictionaryService } from '#lib/services/dictionary'
export { NotFoundError, type NotFoundEntity } from '#lib/services/errors'
export { createReaderService } from '#lib/services/reader'
export { createStaticSyncStatus, createSyncService } from '#lib/services/sync'
export {
	buildTextCompletionSummary,
	createTextService,
	getTextUnfamiliarStats,
	type TextCompletionSummary,
} from '#lib/services/text'
export { createWordService } from '#lib/services/word'
