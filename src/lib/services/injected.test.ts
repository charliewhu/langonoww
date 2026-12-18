import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import {
	createDictionaryService,
	createReaderService,
	createServices,
	createTextService,
	createWordService,
} from '#lib/services'
import { MockDictionaryRepository, MockUnitOfWork } from '#lib/test-utils/services'

const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
const readerId = '1:es'

function createDictionary() {
	return domain.Dictionary.create({
		language: spanish,
		entries: [
			domain.DictionaryEntry.create({
				headword: 'amigo',
				partOfSpeech: 'n',
				frequency: 500,
				translations: [new domain.Translation({ text: 'friend', partOfSpeech: 'n' })],
				forms: ['amigo', 'amigos'],
			}),
		],
	})
}

function setup() {
	const uow = new MockUnitOfWork()
	const reader = domain.Reader.create({
		user: domain.User.reconstitute({ id: '1' }),
		language: spanish,
	})
	uow.readers.save(reader)
	const dictionaries = new MockDictionaryRepository()
	return { uow, dictionaries }
}

describe('injected services', () => {
	it('creates bound concept services around injected ports', async () => {
		const { uow, dictionaries } = setup()
		const services = createServices({ uow, dictionaries })

		expect(services.reader.getReader(readerId)?.id).toEqual(readerId)
		const text = await services.text.createText(readerId, {
			title: 'title',
			content: 'hola amigo',
		})
		const word = text.words.find((textWord) => textWord.name === 'amigo')!.word!
		await services.word.markWordKnown(readerId, word.id)

		expect(await services.text.getText(readerId, text.id)).toEqual(text)
		expect(await services.word.getKnownWordsCount(readerId)).toEqual(1)
		expect(await services.word.getDifficultWordsCount(readerId)).toEqual(0)
		expect((await services.word.getWords(readerId)).map((item) => item.name)).toEqual([
			'hola',
			'amigo',
		])
	})

	it('wires the Dictionary service to the injected Dictionary port', () => {
		const { uow, dictionaries } = setup()
		dictionaries.save(createDictionary())

		const services = createServices({ uow, dictionaries })
		const service = createDictionaryService(dictionaries)

		expect(
			services.dictionary.lookupTranslations(spanish, 'amigos').map((t) => t.format()),
		).toEqual(['friend (n)'])
		expect(service.lookupTranslations(spanish, 'amigos').map((t) => t.format())).toEqual([
			'friend (n)',
		])
		expect('dictionaries' in uow).toEqual(false)
	})

	it('exposes the same concept factories individually', async () => {
		const { uow } = setup()
		const readers = createReaderService(uow)
		const texts = createTextService(uow)
		const words = createWordService(uow)

		const text = await texts.createText(readerId, { title: 'title', content: 'hola' })
		const word = text.words[0].word!
		await words.markWordDifficult(readerId, word.id)

		expect(readers.getReader(readerId)?.id).toEqual(readerId)
		expect(await words.getDifficultWordsCount(readerId)).toEqual(1)
	})
})
