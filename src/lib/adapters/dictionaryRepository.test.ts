import { describe, expect, it } from 'vitest'
import {
	createDictionaryStoreWithSchema,
	createStoreWithSchema,
	seedDefaults,
	seedDictionary,
} from '#lib/adapters/db'
import { appReadingDefaults } from '#lib/composition/defaults'
import { TinybaseDictionaryRepository } from './dictionaryRepository'
import { createTestUow } from '#lib/test-utils/uow'
import * as domain from '#lib/domain'
import { createDictionaryService, createTextService, createWordService } from '#lib/services'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const seed = createSpanishDictionarySeed()
const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
const french = new domain.Language({ code: 'fr', name: 'French' })

function createSeededStores() {
	const store = createStoreWithSchema()
	seedDefaults(store, appReadingDefaults())
	const dictionaryStore = createDictionaryStoreWithSchema()
	seedDictionary(dictionaryStore, seed)
	return { store, dictionaryStore }
}

function createSpanishDictionary(stores: ReturnType<typeof createSeededStores>) {
	const repo = new TinybaseDictionaryRepository(stores.dictionaryStore)
	return repo.get(spanish)
}

function createDictionaryServiceFor(stores: ReturnType<typeof createSeededStores>) {
	return createDictionaryService(new TinybaseDictionaryRepository(stores.dictionaryStore))
}

describe('TinybaseDictionaryRepository', () => {
	it('reconstitutes the Spanish Language Dictionary from the dictionary store', () => {
		const stores = createSeededStores()
		const dictionary = createSpanishDictionary(stores)

		expect(dictionary?.language.code).toEqual('es')
		expect(dictionary?.entries).toHaveLength(4)
		expect(
			dictionary
				?.lookup('HOLA')
				.map((entry) => entry.translations.map((translation) => translation.format())),
		).toEqual([['hello (interj)', 'hi (interj)']])
		expect(
			dictionary
				?.lookup('HOLA')[0]
				.translations.every((translation) => translation instanceof domain.Translation),
		).toEqual(true)
	})

	it('returns undefined when the Language has no seeded Dictionary', () => {
		const store = createStoreWithSchema()
		seedDefaults(store, appReadingDefaults())
		const dictionaryStore = createDictionaryStoreWithSchema()
		const repo = new TinybaseDictionaryRepository(dictionaryStore)

		expect(repo.get(spanish)).toBeUndefined()
	})

	it('resolves forms, ranks ambiguous matches and exposes multiple senses through lookup', () => {
		const stores = createSeededStores()
		const dictionary = createDictionaryServiceFor(stores)

		expect(dictionary.lookupTranslations(spanish, 'amigos').map((t) => t.format())).toEqual([
			'friend (n)',
		])
		expect(dictionary.lookupTranslations(spanish, 'Vino').map((t) => t.format())).toEqual([
			'to come (v)',
			'wine (n)',
		])
		expect(dictionary.lookupTranslations(spanish, 'hola').map((t) => t.format())).toEqual([
			'hello (interj)',
			'hi (interj)',
		])
		expect(dictionary.lookupTranslations(spanish, 'desconocido')).toEqual([])
		expect(dictionary.lookupTranslations(french, 'hola')).toEqual([])
	})

	it('reflects a newer seed version after reconciliation in the same repository', () => {
		const stores = createSeededStores()
		const repo = new TinybaseDictionaryRepository(stores.dictionaryStore)

		expect(repo.get(spanish)?.lookup('hola')).toHaveLength(1)
		seedDictionary(stores.dictionaryStore, {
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
				.map((entry) => entry.translations.map((translation) => translation.format())),
		).toEqual([['pal (n)']])
	})

	it('reflects a newer seed version after reconciliation', () => {
		const stores = createSeededStores()
		seedDictionary(stores.dictionaryStore, {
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
		const dictionary = createDictionaryServiceFor(stores)

		expect(dictionary.lookupTranslations(spanish, 'amigos').map((t) => t.format())).toEqual([
			'pal (n)',
		])
		expect(dictionary.lookupTranslations(spanish, 'hola')).toEqual([])
	})

	it('keeps the Dictionary store untouched when Reader data is committed', async () => {
		const stores = createSeededStores()
		const dictionaryBefore = stores.dictionaryStore.getTables()
		const dictionary = createDictionaryServiceFor(stores)
		const { uow } = createTestUow(stores.store, stores.dictionaryStore)

		const text = await createTextService(uow).createText('1:es', {
			title: 'Hola',
			content: 'hola amigo',
		})
		await createWordService(uow).markWordKnown('1:es', text.words[0].word!.id)

		expect(stores.dictionaryStore.getTables()).toEqual(dictionaryBefore)
		expect(dictionary.lookupTranslations(spanish, 'amigos').map((t) => t.format())).toEqual([
			'friend (n)',
		])
		expect(stores.store.getTable('words')[text.words[0].word!.id]?.status).toEqual('known')
	})
})
