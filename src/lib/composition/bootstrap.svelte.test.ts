import { afterEach, describe, expect, it, vi } from 'vitest'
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

function snapshotTables(tables: unknown) {
	return JSON.parse(JSON.stringify(tables)) as unknown
}

afterEach(async () => {
	vi.restoreAllMocks()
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
		expect(services.reader.getReader('1:es')!.language.name).toEqual('Spanish')
		expect(
			services.dictionary
				.lookupTranslations(new domain.Language({ code: 'es', name: 'Spanish' }), 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		expect(await services.word.getWords('1:es')).toEqual([])
	})

	it('persists Reader writes only to the reading database', async () => {
		const readingDb = trackDatabase('bootstrap-write-reading')
		const dictionaryDb = trackDatabase('bootstrap-write-dictionary')
		const seed = createSpanishDictionarySeed()
		const { services } = await bootstrap({
			readingDatabaseName: readingDb,
			dictionaryDatabaseName: dictionaryDb,
			dictionarySeedVersion: seed.version,
			loadDictionarySeed: async () => seed,
		})
		const dictionaryBefore = snapshotTables(await readRawTables(dictionaryDb))
		const writtenDatabases: string[] = []
		const originalPut = IDBObjectStore.prototype.put
		const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
			this: IDBObjectStore,
			...args: [unknown, unknown?]
		) {
			writtenDatabases.push(this.transaction.db.name)
			return originalPut.apply(this, args as never)
		})

		const text = await services.text.createText('1:es', {
			title: 'Hola',
			content: 'hola amigo',
		})
		await services.word.markWordKnown('1:es', text.words[0].word!.id)

		expect(put).toHaveBeenCalled()
		expect(new Set(writtenDatabases)).toEqual(new Set([readingDb]))
		expect(snapshotTables(await readRawTables(dictionaryDb))).toEqual(dictionaryBefore)
		const reading = await readRawTables(readingDb)
		expect(
			(reading.words?.[text.words[0].word!.id] as { status?: string } | undefined)?.status,
		).toEqual('known')
		await expect(services.text.getText('1:es', text.id)).resolves.toBeDefined()
	})
})
