import { afterEach, describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import { bootstrap } from '#lib/composition/bootstrap'
import {
	createItalianDictionarySeed,
	createSpanishDictionarySeed,
} from '#lib/test-utils/dictionary'
import { readRawTables } from '#lib/test-utils/indexedDb'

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

afterEach(async () => {
	vi.restoreAllMocks()
	for (const name of databases) {
		await deleteDatabase(name)
	}
	databases.clear()
})

describe('composition bootstrap', () => {
	it('opens isolated stores, seeds Spanish and Italian defaults, and wires services', async () => {
		const readingDb = trackDatabase('bootstrap-reading')
		const dictionaryDb = trackDatabase('bootstrap-dictionary')
		const spanishSeed = createSpanishDictionarySeed({ version: 3 })
		const italianSeed = createItalianDictionarySeed({ version: 1 })

		const result = await bootstrap({
			readingDatabaseName: readingDb,
			dictionaryDatabaseName: dictionaryDb,
			dictionarySeeds: [
				{ language: 'es', version: 3, loadSeed: async () => spanishSeed },
				{ language: 'it', version: 1, loadSeed: async () => italianSeed },
			],
		})
		expect(Object.keys(result)).toEqual(['services'])
		const { services } = result

		const reading = await readRawTables(readingDb)
		expect(reading.users).toEqual({ '1': { id: '1' } })
		expect(reading.languages).toEqual({
			es: { code: 'es', name: 'Spanish' },
			it: { code: 'it', name: 'Italian' },
		})
		expect(reading.readers).toEqual({
			'1:es': { id: '1:es', user: '1', language: 'es' },
			'1:it': { id: '1:it', user: '1', language: 'it' },
		})
		const dictionary = await readRawTables(dictionaryDb)
		expect(dictionary.dictionaries).toEqual({
			es: { language: 'es', version: 3 },
			it: { language: 'it', version: 1 },
		})

		expect(services.reader.getReader('1:es')!.language.name).toEqual('Spanish')
		expect(services.reader.getReader('1:it')!.language.name).toEqual('Italian')
		const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
		const italian = new domain.Language({ code: 'it', name: 'Italian' })
		expect(
			services.dictionary
				.lookupTranslations(spanish, 'hola')
				.map((translation) => translation.format()),
		).toEqual(['hello (interj)', 'hi (interj)'])
		expect(
			services.dictionary
				.lookupTranslations(italian, 'uomini')
				.map((translation) => translation.format()),
		).toEqual(['man (n)'])
		expect(await services.word.getWords('1:es')).toEqual([])
		expect(await services.word.getWords('1:it')).toEqual([])
	})
})
