import { describe, expect, it } from 'vitest'
import { createDictionaryStoreWithSchema, seedDictionary } from '#lib/adapters/dictionary/schema'
import { createDictionaryRepository } from '../dictionaryRepository'
import * as domain from '#lib/domain'
import { createSpanishDictionarySeed } from '#lib/test-utils/dictionary'

const seed = createSpanishDictionarySeed()
const spanish = new domain.Language({ code: 'es', name: 'Spanish' })

function createSeededDictionaryStore() {
	const dictionaryStore = createDictionaryStoreWithSchema()
	seedDictionary(dictionaryStore, seed)
	return dictionaryStore
}

describe('dictionary repository', () => {
	it('reconstitutes the Spanish Language Dictionary from persisted rows', () => {
		const repo = createDictionaryRepository(createSeededDictionaryStore())
		const dictionary = repo.get(spanish)

		expect(dictionary?.language.code).toEqual('es')
		expect(dictionary?.entries).toHaveLength(4)
		const hola = dictionary?.entries.find((entry) => entry.headword === 'hola')
		expect(hola?.partOfSpeech).toEqual('interj')
		expect(hola?.forms).toEqual(['hola'])
		expect(hola?.translations.map((translation) => translation.format())).toEqual([
			'hello (interj)',
			'hi (interj)',
		])
		expect(
			hola?.translations.every((translation) => translation instanceof domain.Translation),
		).toEqual(true)
	})

	it('returns undefined when the Language has no seeded Dictionary', () => {
		const repo = createDictionaryRepository(createDictionaryStoreWithSchema())

		expect(repo.get(spanish)).toBeUndefined()
	})

	it('refreshes the cached Dictionary when the seed version changes', () => {
		const dictionaryStore = createSeededDictionaryStore()
		const repo = createDictionaryRepository(dictionaryStore)
		const before = repo.get(spanish)

		expect(before?.entries).toHaveLength(4)

		seedDictionary(dictionaryStore, {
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

		const after = repo.get(spanish)
		expect(after).not.toBe(before)
		expect(after?.entries.map((entry) => entry.headword)).toEqual(['amigo'])
		expect(after?.entries[0].translations.map((translation) => translation.format())).toEqual([
			'pal (n)',
		])
	})

	it('reports a preloaded store as ready and idempotently loaded', async () => {
		const repo = createDictionaryRepository(createSeededDictionaryStore())

		expect(repo.getStatus(spanish)).toEqual('ready')
		await expect(repo.ensureLoaded(spanish)).resolves.toBeUndefined()
		expect(repo.subscribe(() => {})).toBeTypeOf('function')
	})
})
