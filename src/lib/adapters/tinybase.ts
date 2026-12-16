import { getTables as tinybaseGetTables } from 'tinybase/ui-svelte'
import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
import type { NoValuesSchema } from 'tinybase'
import { tablesSchema } from './db'

export type TinybaseSchema = [typeof tablesSchema, NoValuesSchema]

type TinybaseUi = WithSchemas<TinybaseSchema>

export const getTables = tinybaseGetTables as unknown as TinybaseUi['getTables']
