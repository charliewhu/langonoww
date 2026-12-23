import { afterEach, describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import { bootstrap } from '#lib/app/bootstrap'
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
} from '#lib/test-utils/dictionary'
import { readRawTables } from '#lib/test-utils/indexedDb'

const databases = new Set<string>()

const routeConfig = {
	user: domain.User.reconstitute({ id: '1' }),
}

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

afterEach(async () => {
	vi.restoreAllMocks()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('composition bootstrap', () => {
	it('opens the reading store without seeding defaults or opening Dictionary stores, then loads only the requested Language', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDbs = {
			es: trackDatabase('bootstrap-dictionary-es'),
			it: trackDatabase('bootstrap-dictionary-it'),
		}
		const spanishSeed = createSpanishDictionarySeed({ version: 3 })
		const italianSeed = createItalianDictionarySeed({ version: 1 })
		const loadSpanishSeed = vi.fn(async () => spanishSeed)
		const loadItalianSeed = vi.fn(async () => italianSeed)

		const result = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: (languageCode) =>
				dictionaryDbs[languageCode as keyof typeof dictionaryDbs],
			dictionarySeeds: [
				{ language: 'es', version: 3, loadSeed: loadSpanishSeed },
				{ language: 'it', version: 1, loadSeed: loadItalianSeed },
			],
		})
		expect(Object.keys(result)).toEqual(['services'])
		const { services } = result

		const reading = await readRawTables(readingDb)
		expect(reading.users ?? {}).toEqual({})
		expect(reading.languages ?? {}).toEqual({})
		expect(reading.readers ?? {}).toEqual({})

		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		const italian = new domain.Language({ code: 'it', name: 'Italian' })
		expect(services.dictionary.getStatus(spanish)).toEqual('idle')
		expect(services.dictionary.getStatus(italian)).toEqual('idle')
		expect(loadSpanishSeed).not.toHaveBeenCalled()
		expect(loadItalianSeed).not.toHaveBeenCalled()
		expect(services.dictionary.lookupTranslations(spanish, 'hola')).toEqual([])
		expect(loadSpanishSeed).not.toHaveBeenCalled()

		await services.dictionary.ensureLoaded(spanish)

		expect(loadSpanishSeed).toHaveBeenCalledTimes(1)
		expect(loadItalianSeed).not.toHaveBeenCalled()
		expect(services.dictionary.getStatus(spanish)).toEqual('ready')
		expect(services.dictionary.getStatus(italian)).toEqual('idle')
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		const spanishRows = await readRawTables(dictionaryDbs.es)
		expect(spanishRows.dictionaries).toEqual({ es: { language: 'es', version: 3 } })
		expect(Object.keys(spanishRows.dictionary_entries ?? {})).toEqual(
			expect.arrayContaining(['es:hola:interj']),
		)
		expect(services.dictionary.lookupTranslations(italian, 'uomini')).toEqual([])

		await services.dictionary.ensureLoaded(italian)

		expect(loadItalianSeed).toHaveBeenCalledTimes(1)
		expect(services.dictionary.getStatus(italian)).toEqual('ready')
		expect(
			services.dictionary
				.lookupTranslations(italian, 'uomini')
				.map((translation) => translation.format()),
		).toEqual(['man (n)'])
		const italianRows = await readRawTables(dictionaryDbs.it)
		expect(italianRows.dictionaries).toEqual({ it: { language: 'it', version: 1 } })
		expect(Object.keys(italianRows.dictionary_entries ?? {})).toEqual(
			expect.arrayContaining(['it:uomo:n']),
		)

		expect(await services.word.getWords(spanish)).toEqual([])
		expect(await services.word.getWords(italian)).toEqual([])

		await services.reader.ensureReader(spanish)
		const afterEnsure = await readRawTables(readingDb)
		expect(afterEnsure.users).toEqual({ '1': { id: '1' } })
		expect(afterEnsure.languages).toEqual({ es: { code: 'es', name: 'Spanish' } })
		expect(afterEnsure.readers).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
		})
	})

	it('records a Dictionary load failure on the Language status without failing boot', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		const failure = new Error('seed fetch failed')
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [
				{
					language: 'es',
					version: 3,
					loadSeed: async () => {
						throw failure
					},
				},
			],
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

		await expect(services.dictionary.ensureLoaded(spanish)).rejects.toThrow('seed fetch failed')
		expect(services.dictionary.getStatus(spanish)).toEqual('error')
		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()
		const reading = await readRawTables(readingDb)
		expect(reading.readers ?? {}).toEqual({})
	})
	it('rejects a fetched seed whose version does not match the manifest version', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary-es')
		const { services } = await bootstrap({
			...routeConfig,
			readingDatabaseName: readingDb,
			dictionaryDatabaseNameFor: () => dictionaryDb,
			dictionarySeeds: [
				{
					language: 'es',
					version: 3,
					loadSeed: async () => createSpanishDictionarySeed({ version: 2 }),
				},
			],
		})
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

		await expect(services.dictionary.ensureLoaded(spanish)).rejects.toThrow(
			/Dictionary seed version mismatch for es/,
		)
		expect(services.dictionary.getStatus(spanish)).toEqual('error')
		expect(services.dictionary.getDictionary(spanish)).toBeUndefined()
	})
})
