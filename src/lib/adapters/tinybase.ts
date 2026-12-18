import { getTable as tinybaseGetTable } from 'tinybase/ui-svelte'
import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
import type { Store, Tables } from 'tinybase/with-schemas'
import type { NoValuesSchema } from 'tinybase'
import { tablesSchema } from './db'

export type TinybaseSchema = [typeof tablesSchema, NoValuesSchema]

type TinybaseUi = WithSchemas<TinybaseSchema>

export const getTable = tinybaseGetTable as unknown as TinybaseUi['getTable']

type ReadingTableName = 'languages' | 'readers' | 'texts' | 'words' | 'text_words'
export type ReadingTables = Pick<Tables<typeof tablesSchema>, ReadingTableName>

export function createReactiveReadingTables(store: Store<TinybaseSchema>) {
	const languages = getTable('languages', store)
	const readers = getTable('readers', store)
	const texts = getTable('texts', store)
	const words = getTable('words', store)
	const textWords = getTable('text_words', store)

	return () => ({
		languages: languages.current,
		readers: readers.current,
		texts: texts.current,
		words: words.current,
		text_words: textWords.current,
	})
}
