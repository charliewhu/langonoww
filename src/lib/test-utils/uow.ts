import * as domain from '#lib/domain'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as tinybaseTransaction from '#lib/adapters/store/tinybaseTransaction'
import * as unitOfWork from '#lib/services/unitOfWork'

export const testReadingDefaults = {
	user: domain.User.reconstitute({ id: '1' }),
	languages: [
		new domain.Language({ code: 'es', name: 'Spanish' }),
		new domain.Language({ code: 'it', name: 'Italian' }),
	],
}

export function createTestUow(
	store = readingSchema.createReadingStoreWithSchema(),
	dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema(),
	persist?: () => Promise<unknown>,
) {
	readingSchema.seedDefaults(store, testReadingDefaults)
	const readers = readerRepository.createReaderRepository(store)
	return {
		store,
		dictionaryStore,
		uow: unitOfWork.createUnitOfWork({
			transaction: tinybaseTransaction.createTinybaseTransaction(store),
			readers,
			persist,
		}),
	}
}
