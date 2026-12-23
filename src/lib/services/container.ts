import type * as domain from '#lib/domain'
import * as dictionary from '#lib/services/dictionary'
import type { IDictionaryRepository, ISyncStatus, IUnitOfWork } from '#lib/services/ports'
import * as reader from '#lib/services/reader'
import * as sync from '#lib/services/sync'
import * as text from '#lib/services/text'
import * as word from '#lib/services/word'

export function createServices({
	user,
	uow,
	dictionaries,
	sync: syncStatus,
}: {
	user: domain.User
	uow: IUnitOfWork
	dictionaries: IDictionaryRepository
	sync?: ISyncStatus
}) {
	return {
		reader: reader.createReaderService(uow, user),
		text: text.createTextService(uow, user),
		word: word.createWordService(uow, user),
		dictionary: dictionary.createDictionaryService(dictionaries),
		sync: syncStatus ?? sync.createStaticSyncStatus(),
	}
}

export type Services = ReturnType<typeof createServices>
