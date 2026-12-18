import { describe, it, expect, beforeEach } from 'vitest'
import {
	createStoreWithSchema,
	migrateLegacyData,
	seedDefaults,
	type TinybaseStore,
} from '#lib/adapters/db'
import { appReadingDefaults } from '#lib/composition/defaults'
import { createUow } from './uow'
import { TinybaseRepository } from './repository'
import * as domain from '#lib/domain'
import { NotFoundError, createServices, getTextUnfamiliarStats } from '#lib/services'
import { MockDictionaryRepository } from '#lib/test-utils/services'

const readerId = '1:es'
const title = 'Test Title'
const content = 'Hello world'
const spanishLanguage = new domain.Language({ code: 'es', name: 'Spanish' })

function createReader() {
	return domain.Reader.create({
		user: domain.User.reconstitute({ id: '1' }),
		language: spanishLanguage,
	})
}

function createDomainObjects() {
	const r = createReader()
	r.addText({ title, content })

	return r
}

function addDbObjects(store: TinybaseStore) {
	const r = createDomainObjects()

	r.texts.map((t) => {
		store.setRow('texts', t.id, { reader: readerId, title: t.title, content: t.content })
		t.words.map((tw) => {
			if (tw.word) {
				store.setRow('words', tw.word.id, {
					reader: readerId,
					name: tw.word.name,
					status: tw.word.status,
				})
			}
			store.setRow('text_words', tw.id, {
				text: t.id,
				word: tw.word ? tw.word!.id : tw.word,
				name: tw.name,
				order: tw.order,
			})
		})
	})

	return r
}

describe('TinybaseRepository', () => {
	let store: TinybaseStore
	let repo: TinybaseRepository

	beforeEach(() => {
		store = createStoreWithSchema()
		seedDefaults(store, appReadingDefaults())
		repo = new TinybaseRepository(store)
	})

	it('loads database rows and returns domain objects with correct structure', () => {
		const r = addDbObjects(store)

		// Load and construct domain objects
		const reader = repo.get(readerId)!

		// Assert Texts are constructed
		expect(reader.texts).toHaveLength(1)
		const text = reader.texts[0]
		expect(text).toBeInstanceOf(domain.Text)
		expect(text.title).toBe(title)
		expect(text.content).toBe(content)

		// Assert Words are constructed
		expect(reader.words).toHaveLength(r.words.length)
		const word = reader.words[0]
		expect(word).toBeInstanceOf(domain.Word)
		expect(word.name).toBe('hello')
		expect(word.status).toBe('unknown')
	})

	it('saves domain objects to database', async () => {
		const r = createDomainObjects()

		repo.save(r)

		const texts = store.getTable('texts')
		const row = Object.values(texts)[0]
		expect(row.title).toBe(r.texts[0].title)
		expect(row.content).toBe(r.texts[0].content)

		const words = store.getTable('words')
		const rows = Object.values(words)
		expect(rows.length).toEqual(2)
		expect(rows[0].name).toBe(content.split(' ')[0].toLowerCase())
	})

	it('can update db objects', async () => {
		// save to repo
		let r = createDomainObjects()
		repo.save(r)

		// load from repo
		r = repo.get(r.id)!

		// make changes
		r.words[0].markAsKnown()

		// save to repo
		repo.save(r)

		// assert db object updated
		expect(Object.values(store.getTable('words'))[0].status).toEqual('known')
		// assert correct number of db rows
		expect(Object.values(store.getTable('words')).length).toEqual(2)
	})

	it('round-trips domain objects through the store', () => {
		const r = createDomainObjects()
		r.words[1].markAsDifficult()
		repo.save(r)

		const loaded = repo.get(readerId)!

		expect(loaded.id).toEqual(r.id)
		expect(loaded.texts).toHaveLength(1)
		expect(loaded.texts[0].id).toEqual(r.texts[0].id)
		expect(loaded.texts[0].title).toEqual(r.texts[0].title)
		expect(loaded.texts[0].content).toEqual(r.texts[0].content)
		expect(loaded.texts[0].words.map((w) => ({ id: w.id, name: w.name, order: w.order }))).toEqual(
			r.texts[0].words.map((w) => ({ id: w.id, name: w.name, order: w.order })),
		)
		expect(loaded.words.map((w) => ({ id: w.id, name: w.name, status: w.status }))).toEqual(
			r.words.map((w) => ({ id: w.id, name: w.name, status: w.status })),
		)
		expect(loaded.texts[0].words[0].word).toBe(loaded.words[0])
	})

	it('derives content kinds from persisted rows', () => {
		const r = createReader()
		r.addText({ title, content: 'Hello,\nworld!' })
		repo.save(r)

		const loaded = repo.get(readerId)!

		expect(loaded.texts[0].words.map((w) => [w.name, w.kind])).toEqual([
			['Hello', 'word'],
			[',', 'punctuation'],
			['\n', 'newline'],
			['world', 'word'],
			['!', 'punctuation'],
		])
	})

	it('throws on invalid persisted rows', () => {
		store.setRow('texts', 'bad', { reader: readerId, title: '', content })

		expect(() => repo.get(readerId)).toThrow()
	})

	it('round-trips seen counts through the store', () => {
		const r = createReader()
		const text = r.addText({ title, content: 'hola amigo hola, hola!' })
		const hola = r.words.find((w) => w.name === 'hola')!
		const amigo = r.words.find((w) => w.name === 'amigo')!
		hola.markAsKnown()
		amigo.markAsDifficult()
		text.complete()

		repo.save(r)
		const loaded = repo.get(readerId)!

		expect(loaded.words.map((w) => [w.name, w.seenCount])).toEqual([
			['hola', 4],
			['amigo', 2],
		])
		expect(Object.values(store.getTable('words')).map((row) => row.seen)).toEqual([4, 2])
	})

	it('reconstitutes legacy words without a seen count as zero', () => {
		addDbObjects(store)
		const words = store.getTable('words')
		const legacyId = Object.keys(words)[0]
		store.setRow('words', legacyId, {
			reader: readerId,
			name: words[legacyId].name,
			status: words[legacyId].status,
		})

		const loaded = repo.get(readerId)!

		expect(loaded.words.find((w) => w.id === legacyId)!.seenCount).toEqual(0)
	})

	it('round-trips completion state through the store', () => {
		const r = createReader()
		const text = r.addText({ title, content: 'hola hola' })
		text.complete()
		r.words[0].markAsDifficult()

		repo.save(r)
		const loaded = repo.get(readerId)!
		const loadedText = loaded.texts[0]

		expect(loadedText.completed).toEqual(true)
		expect(loadedText.completionCount).toEqual(1)
		expect(loadedText.firstCompletedAt).toEqual(text.firstCompletedAt)
		expect(loadedText.lastCompletedAt).toEqual(text.lastCompletedAt)
		expect(loadedText.firstCompletedAt).toEqual(expect.any(Number))
		expect(loadedText.lastCompletedAt).toEqual(expect.any(Number))
		expect(loaded.words[0].status).toEqual('difficult')
		expect(loaded.words[0].seenCount).toEqual(2)

		const row = store.getRow('texts', text.id)
		expect(row.firstCompletedAt).toEqual(text.firstCompletedAt)
		expect(row.lastCompletedAt).toEqual(text.lastCompletedAt)
		expect(row.completionCount).toEqual(1)
	})

	it('reconstitutes legacy texts without completion data as never completed', () => {
		addDbObjects(store)

		const loaded = repo.get(readerId)!
		const legacy = loaded.texts[0]

		expect(legacy.completed).toEqual(false)
		expect(legacy.completionCount).toEqual(0)
		expect(legacy.firstCompletedAt).toBeUndefined()
		expect(legacy.lastCompletedAt).toBeUndefined()
		expect(legacy.lastNewlyKnownWordIds).toEqual([])
	})

	it('round-trips the most recent newly known word ids through the store', () => {
		const r = createReader()
		const text = r.addText({ title, content: 'uno dos dos tres, tres tres!' })
		const word = (name: string) => r.words.find((w) => w.name === name)!
		word('uno').markAsKnown()
		word('dos').markAsDifficult()

		text.complete()
		repo.save(r)
		const loaded = repo.get(readerId)!
		const loadedText = loaded.texts[0]

		expect(loadedText.lastNewlyKnownWordIds).toEqual([word('tres').id])
		expect(text.lastNewlyKnownWordIds).toEqual([word('tres').id])
		expect(getTextUnfamiliarStats(loadedText)).toEqual({
			unfamiliarCount: 2,
			unfamiliarPercentage: 33,
		})
		expect(loaded.words.filter((w) => w.status === 'difficult').map((w) => w.name)).toEqual(['dos'])
	})

	it('scopes Texts and Words to the requested Reader', () => {
		const spanish = createReader()
		const spanishText = spanish.addText({ title: 'es', content: 'hola hola' })
		spanish.words[0].markAsKnown()
		spanishText.complete()

		const french = domain.Reader.create({
			user: domain.User.reconstitute({ id: '1' }),
			language: new domain.Language({ code: 'fr', name: 'French' }),
		})
		french.addText({ title: 'fr', content: 'hola' })
		french.words[0].markAsDifficult()

		store.setRow('languages', 'fr', { code: 'fr', name: 'French' })
		repo.save(spanish)
		repo.save(french)

		const loadedSpanish = repo.get('1:es')!
		const loadedFrench = repo.get('1:fr')!

		expect(loadedSpanish.user.id).toEqual('1')
		expect(loadedSpanish.language.code).toEqual('es')
		expect(loadedSpanish.texts.map((text) => text.title)).toEqual(['es'])
		expect(loadedSpanish.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hola', 'known', 3],
		])

		expect(loadedFrench.user.id).toEqual('1')
		expect(loadedFrench.language.code).toEqual('fr')
		expect(loadedFrench.texts.map((text) => text.title)).toEqual(['fr'])
		expect(loadedFrench.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hola', 'difficult', 1],
		])
	})

	it('reconstructs the Reader Language from its persisted languages row', () => {
		const r = createDomainObjects()
		repo.save(r)
		store.setRow('languages', 'es', { code: 'es', name: 'Español' })

		expect(repo.get(readerId)!.language.name).toEqual('Español')
	})

	it('does not fall back to a catalog when the persisted Language row is missing', () => {
		const r = createDomainObjects()
		repo.save(r)
		store.delRow('languages', 'es')

		expect(() => repo.get(readerId)).toThrow('Invalid reader language')
	})

	it('loads legacy language-less data after migration preserving progress', () => {
		const legacyStore = createStoreWithSchema()
		legacyStore.setRow('readers', '0', { id: '1' })
		legacyStore.setRow('texts', 'legacy-text', {
			reader: '1',
			title: 'legacy title',
			content: 'hola amigo hola',
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
			lastNewlyKnownWordIds: JSON.stringify(['legacy-amigo']),
		})
		legacyStore.setRow('words', 'legacy-hola', {
			reader: '1',
			name: 'hola',
			status: 'known',
			seen: 4,
		})
		legacyStore.setRow('words', 'legacy-amigo', {
			reader: '1',
			name: 'amigo',
			status: 'difficult',
			seen: 3,
		})
		legacyStore.setRow('text_words', 'tw1', {
			text: 'legacy-text',
			word: 'legacy-hola',
			name: 'hola',
			order: 0,
		})
		legacyStore.setRow('text_words', 'tw2', {
			text: 'legacy-text',
			word: 'legacy-amigo',
			name: 'amigo',
			order: 1,
		})
		legacyStore.setRow('text_words', 'tw3', {
			text: 'legacy-text',
			word: 'legacy-hola',
			name: 'hola',
			order: 2,
		})

		migrateLegacyData(legacyStore, appReadingDefaults())
		const migratedRepo = new TinybaseRepository(legacyStore)
		const loaded = migratedRepo.get(readerId)!

		expect(loaded.id).toEqual('1:es')
		expect(loaded.language.code).toEqual('es')

		const text = loaded.texts[0]
		expect(text.title).toEqual('legacy title')
		expect(text.content).toEqual('hola amigo hola')
		expect(text.completed).toEqual(true)
		expect(text.completionCount).toEqual(2)
		expect(text.firstCompletedAt).toEqual(100)
		expect(text.lastCompletedAt).toEqual(200)
		expect(text.lastNewlyKnownWordIds).toEqual(['legacy-amigo'])
		expect(getTextUnfamiliarStats(text)).toEqual({
			unfamiliarCount: 1,
			unfamiliarPercentage: 33,
		})
		expect(loaded.words.filter((word) => word.status === 'difficult')).toHaveLength(1)

		expect(
			loaded.words
				.map((word) => ({
					name: word.name,
					status: word.status,
					seenCount: word.seenCount,
				}))
				.sort((a, b) => a.name.localeCompare(b.name)),
		).toEqual([
			{ name: 'amigo', status: 'difficult', seenCount: 3 },
			{ name: 'hola', status: 'known', seenCount: 4 },
		])
	})

	it('loads legacy language-less data from a non-default Reader id after migration preserving progress', () => {
		const legacyStore = createStoreWithSchema()
		legacyStore.setRow('readers', 'legacy-reader', { id: 'legacy-reader' })
		legacyStore.setRow('texts', 'legacy-text', {
			reader: 'legacy-reader',
			title: 'legacy title',
			content: 'hola amigo hola',
			firstCompletedAt: 100,
			lastCompletedAt: 200,
			completionCount: 2,
			lastNewlyKnownWordIds: JSON.stringify(['legacy-amigo']),
		})
		legacyStore.setRow('words', 'legacy-hola', {
			reader: 'legacy-reader',
			name: 'hola',
			status: 'known',
			seen: 4,
		})
		legacyStore.setRow('words', 'legacy-amigo', {
			reader: 'legacy-reader',
			name: 'amigo',
			status: 'difficult',
			seen: 3,
		})
		legacyStore.setRow('text_words', 'tw1', {
			text: 'legacy-text',
			word: 'legacy-hola',
			name: 'hola',
			order: 0,
		})
		legacyStore.setRow('text_words', 'tw2', {
			text: 'legacy-text',
			word: 'legacy-amigo',
			name: 'amigo',
			order: 1,
		})
		legacyStore.setRow('text_words', 'tw3', {
			text: 'legacy-text',
			word: 'legacy-hola',
			name: 'hola',
			order: 2,
		})

		migrateLegacyData(legacyStore, appReadingDefaults())
		const migratedRepo = new TinybaseRepository(legacyStore)
		const loaded = migratedRepo.get(readerId)!

		expect(loaded.texts.map((text) => text.title)).toEqual(['legacy title'])
		expect(loaded.texts[0].completed).toEqual(true)
		expect(loaded.texts[0].lastNewlyKnownWordIds).toEqual(['legacy-amigo'])
		expect(
			loaded.words
				.map((word) => ({
					name: word.name,
					status: word.status,
					seenCount: word.seenCount,
				}))
				.sort((a, b) => a.name.localeCompare(b.name)),
		).toEqual([
			{ name: 'amigo', status: 'difficult', seenCount: 3 },
			{ name: 'hola', status: 'known', seenCount: 4 },
		])
	})

	it('returns undefined when the Reader does not exist', () => {
		expect(repo.get('missing')).toBeUndefined()
	})
})

describe('services over TinybaseRepository', () => {
	function createServicesOverStore() {
		const store = createStoreWithSchema()
		seedDefaults(store, appReadingDefaults())
		const readers = new TinybaseRepository(store)
		const uow = createUow({ store, readers })
		const services = createServices({ uow, dictionaries: new MockDictionaryRepository() })
		return { services }
	}

	it('returns undefined from queries when the Reader does not exist', async () => {
		const { services } = createServicesOverStore()

		expect(services.reader.getReader('missing')).toBeUndefined()
		expect(await services.text.getText('missing', 'missing')).toBeUndefined()
		expect(await services.text.getTextCompletionSummary('missing', 'missing')).toBeUndefined()
		expect(await services.word.getWord('missing', 'missing')).toBeUndefined()
		expect(await services.word.getWords('missing')).toEqual([])
	})

	it('throws NotFoundError from commands when the Reader does not exist', async () => {
		const { services } = createServicesOverStore()
		const commands = [
			() => services.text.createText('missing', { title, content }),
			() => services.text.completeText('missing', 'missing'),
			() => services.word.markWordKnown('missing', 'missing'),
			() => services.word.markWordDifficult('missing', 'missing'),
			() => services.word.markWordUnknown('missing', 'missing'),
		]

		for (const command of commands) {
			const error = await command().catch((caught) => caught)

			expect(error).toBeInstanceOf(NotFoundError)
			expect(error.message).toEqual('Reader not found')
		}
	})
})
