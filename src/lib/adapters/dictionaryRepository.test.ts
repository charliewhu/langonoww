import { describe, expect, it } from 'vitest'
import { createStoreWithSchema, seedDefaultReader, seedDictionary } from '#lib/adapters/db'
import { TinybaseDictionaryRepository } from './dictionaryRepository'
import { createTestTablesHandle } from '#lib/test-utils/uow'
import { createUow } from '#lib/services/uow'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const seed = createSpanishDictionarySeed()

function createSeededStore() {
	const store = createStoreWithSchema()
	seedDefaultReader(store)
	seedDictionary(store, seed)
	return store
}

function createSpanishDictionary(store: ReturnType<typeof createSeededStore>) {
	const repo = new TinybaseDictionaryRepository(store)
	return repo.get(domain.Language.find('es')!)
}

describe('TinybaseDictionaryRepository', () => {
	it('reconstitutes the Spanish Language Dictionary from TinyBase rows', () => {
		const store = createSeededStore()
		const dictionary = createSpanishDictionary(store)

		expect(dictionary?.language.code).toEqual('es')
		expect(dictionary?.entries).toHaveLength(4)
		expect(dictionary?.lookup('HOLA').map((entry) => entry.translations)).toEqual([['hello', 'hi']])
	})

	it('returns undefined when the Language has no seeded Dictionary', () => {
		const store = createStoreWithSchema()
		seedDefaultReader(store)
		const repo = new TinybaseDictionaryRepository(store)

		expect(repo.get(domain.Language.find('es')!)).toBeUndefined()
	})

	it('resolves forms, ranks ambiguous matches and exposes multiple senses through lookup', () => {
		const store = createSeededStore()
		const uow = createUow(store, createTestTablesHandle(store))

		expect(services.lookupTranslations(uow, 'es', 'amigos').map((t) => t.format())).toEqual([
			'friend (n)',
		])
		expect(services.lookupTranslations(uow, 'es', 'Vino').map((t) => t.format())).toEqual([
			'to come (v)',
			'wine (n)',
		])
		expect(services.lookupTranslations(uow, 'es', 'hola').map((t) => t.format())).toEqual([
			'hello (interj)',
			'hi (interj)',
		])
		expect(services.lookupTranslations(uow, 'es', 'desconocido')).toEqual([])
		expect(services.lookupTranslations(uow, 'fr', 'hola')).toEqual([])
	})

	it('reflects a newer seed version after reconciliation in the same repository', () => {
		const store = createSeededStore()
		const repo = new TinybaseDictionaryRepository(store)
		const spanish = domain.Language.find('es')!

		expect(repo.get(spanish)?.lookup('hola')).toHaveLength(1)
		seedDictionary(store, {
			...seed,
			version: 2,
			entries: [
				{
					headword: 'amigo',
					partOfSpeech: 'n',
					frequency: 500,
					translations: ['pal'],
					forms: ['amigo', 'amigos'],
				},
			],
		})

		expect(repo.get(spanish)?.lookup('hola')).toEqual([])
		expect(
			repo
				.get(spanish)
				?.lookup('amigos')
				.map((entry) => entry.translations),
		).toEqual([['pal']])
	})

	it('reflects a newer seed version after reconciliation', () => {
		const store = createSeededStore()
		seedDictionary(store, {
			...seed,
			version: 2,
			entries: [
				{
					headword: 'amigo',
					partOfSpeech: 'n',
					frequency: 500,
					translations: ['pal'],
					forms: ['amigo', 'amigos'],
				},
			],
		})
		const uow = createUow(store, createTestTablesHandle(store))

		expect(services.lookupTranslations(uow, 'es', 'amigos').map((t) => t.format())).toEqual([
			'pal (n)',
		])
		expect(services.lookupTranslations(uow, 'es', 'hola')).toEqual([])
	})
})
