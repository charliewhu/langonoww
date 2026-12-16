import { Provider as TinyBaseProvider, getTables as tinybaseGetTables } from 'tinybase/ui-svelte'
import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
import type { NoValuesSchema } from 'tinybase'
import { tablesSchema } from './db'

export type TinybaseSchema = [typeof tablesSchema, NoValuesSchema]

type TinybaseUi = WithSchemas<TinybaseSchema>

export const Provider = TinyBaseProvider as unknown as TinybaseUi['Provider']
export const getTables = tinybaseGetTables as unknown as TinybaseUi['getTables']
