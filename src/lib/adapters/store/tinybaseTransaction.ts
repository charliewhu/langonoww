import type { OptionalSchemas, Store } from 'tinybase/with-schemas'
import type { TransactionCapability } from '#lib/services/unitOfWork'

export function createTinybaseTransaction<Schemas extends OptionalSchemas>(store: Store<Schemas>) {
	return {
		start() {
			store.startTransaction()
		},
		commit() {
			store.finishTransaction()
		},
		rollback() {
			store.finishTransaction(() => true)
		},
	} satisfies TransactionCapability
}
