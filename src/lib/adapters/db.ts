import { createIndexedDbPersister } from 'tinybase/persisters/persister-indexed-db/with-schemas'
import { createStore } from 'tinybase/with-schemas'

export const tablesSchema = {
	readers: {
		id: { type: 'string' },
	},
	texts: {
		reader: { type: 'string' },
		title: { type: 'string' },
		content: { type: 'string' },
	},
	text_words: {
		text: { type: 'string' },
		word: { type: 'string' },
		name: { type: 'string' },
		order: { type: 'number' },
	},
	words: {
		reader: { type: 'string' },
		name: { type: 'string' },
		status: { type: 'string', default: 'unknown' },
	},
} as const

const store = createStore().setTablesSchema(tablesSchema)

const indexedDbPersister = createIndexedDbPersister(store, 'langonoww')

try {
	await indexedDbPersister.startAutoPersisting()
} catch (error) {
	console.error('Failed to initialize database:', error)
}

// TODO: remove hack, only 1 user with 1 language for now
store.setRow('readers', '1', { id: '1' })

export { store }
