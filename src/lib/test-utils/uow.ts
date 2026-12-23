import * as domain from '#lib/domain'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as adapterUnitOfWork from '#lib/adapters/unitOfWork'

export const testUser = domain.User.reconstitute({ id: '1' })

export function createTestUow(
	store = readingSchema.createReadingStoreWithSchema(),
	dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema(),
	save: () => Promise<unknown> = async () => {},
) {
	const readers = readerRepository.createReaderRepository(store)
	return {
		store,
		dictionaryStore,
		uow: adapterUnitOfWork.createUnitOfWork({
			connection: { store, save },
			readers,
		}),
	}
}
