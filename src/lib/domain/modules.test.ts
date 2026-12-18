import { describe, expect, it } from 'vitest'
import { Dictionary, DictionaryEntry } from './dictionary'
import { Language, Translation } from './language'
import { Reader, Text, TextWord, Word, tokenize } from './reader'
import { User } from './user'

function translation(text: string, partOfSpeech = 'n') {
	return new Translation({ text, partOfSpeech })
}

function popFrom<T>(items: readonly T[]) {
	const mutable = items as T[]
	mutable.pop()
}

describe('domain concept modules', () => {
	it('exports User from the user module', () => {
		const user = User.create()

		expect(user.id).toBeTruthy()
	})

	it('exports Language and Translation from the language module', () => {
		const language = new Language({ code: 'es', name: 'Spanish' })
		const translation = new Translation({ text: 'friend', partOfSpeech: 'n' })

		expect(language.code).toEqual('es')
		expect(translation.format()).toEqual('friend (n)')
	})

	it('exports Dictionary and DictionaryEntry from the dictionary module', () => {
		const entry = DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 10,
			translations: [translation('friend')],
		})
		const dictionary = Dictionary.create({
			language: new Language({ code: 'es', name: 'Spanish' }),
			entries: [entry],
		})

		expect(dictionary.lookup('amigo')).toEqual([entry])
	})

	it('groups Reader, Texts, Words and tokenization in the reader module', () => {
		const reader = Reader.create({
			user: User.create(),
			language: new Language({ code: 'es', name: 'Spanish' }),
		})
		const text = reader.addText({ title: 'title', content: 'hola' })
		const word = Word.create({ name: 'adios' })
		const textWord = TextWord.create({ name: 'hola', order: 0, word: reader.words[0] })

		expect(text).toBeInstanceOf(Text)
		expect(word.name).toEqual('adios')
		expect(textWord.kind).toEqual('word')
		expect(tokenize('hola!')).toEqual([
			{ kind: 'word', value: 'hola' },
			{ kind: 'punctuation', value: '!' },
		])
	})
})

describe('domain immutability through readonly types and defensive copies', () => {
	it('copies DictionaryEntry translations and forms', () => {
		const translations = [translation('friend')]
		const forms = ['amigo']
		const entry = DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 10,
			translations,
			forms,
		})

		translations.push(translation('partner'))
		forms.push('amigos')

		expect(entry.translations.map((item) => item.format())).toEqual(['friend (n)'])
		expect(entry.forms).toEqual(['amigo'])
	})

	it('copies Dictionary entries and lookup matches', () => {
		const language = new Language({ code: 'es', name: 'Spanish' })
		const entry = DictionaryEntry.create({
			headword: 'amigo',
			partOfSpeech: 'n',
			frequency: 10,
			translations: [translation('friend')],
			forms: ['amigo'],
		})
		const entries = [entry]
		const dictionary = Dictionary.create({ language, entries })

		entries.push(entry)

		const matches = dictionary.lookup('amigo')
		popFrom(matches)

		expect(dictionary.entries).toEqual([entry])
		expect(dictionary.lookup('amigo')).toEqual([entry])
		expect(dictionary.lookup('missing')).toEqual([])
	})

	it('copies Reader Texts and Words', () => {
		const reader = Reader.create({
			user: User.create(),
			language: new Language({ code: 'es', name: 'Spanish' }),
		})
		reader.addText({ title: 'title', content: 'hola' })

		popFrom(reader.texts)
		popFrom(reader.words)

		expect(reader.texts).toHaveLength(1)
		expect(reader.words).toHaveLength(1)
	})

	it('copies Text words and newly known word ids', () => {
		const reader = Reader.create({
			user: User.create(),
			language: new Language({ code: 'es', name: 'Spanish' }),
		})
		const text = reader.addText({ title: 'title', content: 'hola amigo' })
		reader.words.find((word) => word.name === 'amigo')!.markAsKnown()
		text.complete()

		popFrom(text.words)
		popFrom(text.lastNewlyKnownWordIds)

		expect(text.words).toHaveLength(3)
		expect(text.lastNewlyKnownWordIds).toEqual([reader.words[0].id])
	})
})
