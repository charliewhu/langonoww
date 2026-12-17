import { describe, expect, it } from 'vitest'
import { createStoreWithSchema, seedDefaults, seedDictionary } from '#lib/adapters/db'
import { TinybaseDictionaryRepository } from './dictionaryRepository'
import { createTestTablesHandle } from '#lib/test-utils/uow'
import { createUow } from '#lib/services/uow'
import * as domain from '#lib/domain'
import * as services from '#lib/services'
import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'

const seed: SpanishDictionarySeed = {
	version: 1,
	language: 'es',
	source: {
		repository: 'fixture',
		commit: '0'.repeat(40),
		attribution: 'fixture',
		license: 'fixture',
	},
	entries: [
		{
			headword: 'hola',
			partOfSpeech: 'interj',
			frequency: 600,
			translations: ['hello', 'hi'],
			forms: ['hola'],
		},
		{
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 500,
			translations: ['friend'],
			forms: ['amigo', 'amigos'],
		},
		{
			headword: 'venir',
			partOfSpeech: 'v',
			frequency: 900,
			translations: ['to come'],
			forms: ['venir', 'vino'],
		},
		{
			headword: 'vino',
			partOfSpeech: 'n',
			frequency: 100,
			translations: ['wine'],
			forms: ['vino', 'vinos'],
		},
	],
}

function createSeededStore() {
	const store = createStoreWithSchema()
	seedDefaults(store)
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
		seedDefaults(store)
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
