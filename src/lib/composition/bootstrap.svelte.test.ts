import { afterEach, describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import { bootstrap } from '#lib/composition/bootstrap'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

type RawTables = Record<string, Record<string, unknown>>

const databases = new Set<string>()

function trackDatabase(prefix: string) {
	const name = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
	databases.add(name)
	return name
}

function deleteDatabase(name: string) {
	return new Promise<void>((resolve, reject) => {
		const request = indexedDB.deleteDatabase(name)
		request.onsuccess = () => resolve()
		request.onerror = () => reject(request.error)
		request.onblocked = () => reject(new Error(`Blocked deleting database ${name}`))
	})
}

function readRawTables(databaseName: string) {
	return new Promise<RawTables>((resolve, reject) => {
		const request = indexedDB.open(databaseName)
		request.onerror = () => reject(request.error)
		request.onsuccess = () => {
			const db = request.result
			const transaction = db.transaction(['t'], 'readonly')
			const getAll = transaction.objectStore('t').getAll()
			let entries: [string, Record<string, unknown>][] = []
			getAll.onsuccess = () => {
				entries = (getAll.result as Array<{ k: string; v: Record<string, unknown> }>).map(
					(row) => [row.k, row.v] as const,
				)
			}
			transaction.oncomplete = () => {
				db.close()
				resolve(Object.fromEntries(entries))
			}
			transaction.onerror = transaction.onabort = () => {
				db.close()
				reject(getAll.error ?? transaction.error)
			}
		}
	})
}

afterEach(async () => {
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('composition bootstrap', () => {
	it('opens isolated stores, injects app defaults, and wires services', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary')
		const seed = createSpanishDictionarySeed()

		const result = await bootstrap({
			readingDatabaseName: readingDb,
			dictionaryDatabaseName: dictionaryDb,
			dictionarySeedVersion: seed.version,
			loadDictionarySeed: async () => seed,
		})
		expect(Object.keys(result)).toEqual(['services'])
		const { services } = result

		const reading = await readRawTables(readingDb)
		expect(reading.users).toEqual({ '1': { id: '1' } })
		expect(reading.languages).toEqual({ es: { code: 'es', name: 'Spanish' } })
		expect(reading.readers).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
		const dictionary = await readRawTables(dictionaryDb)
		expect(dictionary.dictionaries).toEqual({ es: { language: 'es', version: 1 } })

		expect(services.reader.getReader('1:es')!.language.name).toEqual('Spanish')
		expect(
			services.dictionary
				.lookupTranslations(new domain.Language({ code: 'es', name: 'Spanish' }), 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		expect(await services.word.getWords('1:es')).toEqual([])
	})
})
