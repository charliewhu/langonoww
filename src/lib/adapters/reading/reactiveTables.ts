import { createSubscriber } from 'svelte/reactivity'
import type { MergeableStore, Tables } from 'tinybase/with-schemas'
import type { NoValuesSchema } from 'tinybase'
import type { dictionaryTablesSchema } from '#lib/adapters/dictionary/schema'
import type { readingTablesSchema } from '#lib/adapters/reading/schema'

export type ReadingTinybaseSchema = [typeof readingTablesSchema, NoValuesSchema]
export type DictionaryTinybaseSchema = [typeof dictionaryTablesSchema, NoValuesSchema]

type ReadingTableName = 'languages' | 'readers' | 'texts' | 'words' | 'text_words'
export type ReadingTables = Pick<Tables<typeof readingTablesSchema>, ReadingTableName>

function createReactiveTable<TableId extends ReadingTableName>(
	store: MergeableStore<ReadingTinybaseSchema>,
	tableId: TableId,
) {
	const subscribe = createSubscriber((update) => {
		const listenerId = store.addTableListener(tableId, update)
		return () => store.delListener(listenerId)
	})

	return {
		get current() {
			subscribe()
			return store.getTable(tableId)
		},
	}
}

export function createReactiveReadingTables(store: MergeableStore<ReadingTinybaseSchema>) {
	const languages = createReactiveTable(store, 'languages')
	const readers = createReactiveTable(store, 'readers')
	const texts = createReactiveTable(store, 'texts')
	const words = createReactiveTable(store, 'words')
	const textWords = createReactiveTable(store, 'text_words')

	return () => ({
		languages: languages.current,
		readers: readers.current,
		texts: texts.current,
		words: words.current,
		text_words: textWords.current,
	})
}
