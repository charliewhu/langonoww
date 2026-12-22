import * as dictionary from '#lib/domain/dictionary'
import * as validation from '#lib/domain/validation'

export function compareText(a: string, b: string) {
	return a < b ? -1 : a > b ? 1 : 0
}

export class User {
	readonly id: string

	private constructor(id: string) {
		this.id = id
	}

	static create(id: string = crypto.randomUUID()) {
		validation.assertNonEmptyString(id, 'user id')
		return new User(id)
	}

	static reconstitute({ id }: { id: string }) {
		validation.assertNonEmptyString(id, 'user id')
		return new User(id)
	}
}

export function readerIdFor(userId: string, languageCode: string) {
	validation.assertNonEmptyString(userId, 'user id')
	validation.assertNonEmptyString(languageCode, 'language code')
	return `${userId}:${languageCode}`
}

export type WordStatus = 'known' | 'unknown' | 'difficult'

export type TokenKind = 'word' | 'whitespace' | 'newline' | 'punctuation'

export interface Token {
	readonly kind: TokenKind
	readonly value: string
}

const WORD_STATUSES: readonly WordStatus[] = ['known', 'unknown', 'difficult']

export class Reader {
	readonly id: string
	readonly user: User
	readonly language: dictionary.Language
	#texts: Text[]
	#words: Word[]

	private constructor({
		user: currentUser,
		language: currentLanguage,
		texts,
		words,
	}: {
		user: User
		language: dictionary.Language
		texts: readonly Text[]
		words: readonly Word[]
	}) {
		this.user = currentUser
		this.language = currentLanguage
		this.id = readerIdFor(currentUser.id, currentLanguage.code)
		this.#texts = [...texts]
		this.#words = [...words]
	}

	static create({
		user: currentUser,
		language: currentLanguage,
	}: {
		user: User
		language: dictionary.Language
	}) {
		if (!(currentUser instanceof User)) throw new Error('Invalid reader user')
		if (!(currentLanguage instanceof dictionary.Language))
			throw new Error('Invalid reader language')

		return new Reader({ user: currentUser, language: currentLanguage, texts: [], words: [] })
	}

	static reconstitute({
		user: currentUser,
		language: currentLanguage,
		texts,
		words,
	}: {
		user: User
		language: dictionary.Language
		texts: readonly Text[]
		words: readonly Word[]
	}) {
		if (!(currentUser instanceof User)) throw new Error('Invalid reader user')
		if (!(currentLanguage instanceof dictionary.Language))
			throw new Error('Invalid reader language')
		validation.assertArray(texts, 'reader texts')
		validation.assertArray(words, 'reader words')
		if (!texts.every((text) => text instanceof Text)) throw new Error('Invalid reader texts')
		if (!words.every((word) => word instanceof Word)) throw new Error('Invalid reader words')
		validation.assertUniqueIds(texts, 'text')
		validation.assertUniqueIds(words, 'word')

		return new Reader({ user: currentUser, language: currentLanguage, texts, words })
	}

	addText({ id, title, content }: { id?: string; title: string; content: string }) {
		validation.assertNonEmptyString(title, 'text title')
		validation.assertPresentString(content, 'text content')

		const tokens = tokenize(content)
		const words = tokens.map(({ kind, value }, index) =>
			TextWord.create({
				name: value,
				order: index,
				word: kind === 'word' ? this.findOrCreateWord(value) : undefined,
			}),
		)
		const newText = Text.create({ id, title, content, words })

		this.#texts.push(newText)
		return newText
	}

	get texts() {
		const texts: readonly Text[] = [...this.#texts]
		return texts
	}

	get words() {
		const words: readonly Word[] = [...this.#words]
		return words
	}

	private findOrCreateWord(raw: string) {
		// handle punctuation/spaces
		if (!Word.isWord(raw)) return undefined

		const normalised = raw.toLowerCase()
		let word = this.#words.find((w) => w.name == normalised)

		if (!word) {
			word = Word.create({ name: normalised })
			this.#words.push(word)
		}
		return word
	}
}

export function tokenize(content: string) {
	return content
		.split(/(?=[\s:;,!?."()<>])|(?<=[\s:;,!?."()<>])/)
		.filter(Boolean)
		.map((value) => ({ kind: classifyToken(value), value }))
}

function classifyToken(raw: string) {
	if (raw === '\n') return 'newline'
	if (/^\s+$/.test(raw)) return 'whitespace'
	if (Word.isWord(raw)) return 'word'
	return 'punctuation'
}

export class Text {
	readonly id: string
	readonly title: string
	readonly content: string
	#words: TextWord[]
	#firstCompletedAt: number | undefined
	#lastCompletedAt: number | undefined
	#completionCount: number
	#lastNewlyKnownWordIds: string[]

	private constructor({
		id,
		title,
		content,
		words,
		firstCompletedAt,
		lastCompletedAt,
		completionCount,
		lastNewlyKnownWordIds,
	}: {
		id: string
		title: string
		content: string
		words: readonly TextWord[]
		firstCompletedAt?: number
		lastCompletedAt?: number
		completionCount: number
		lastNewlyKnownWordIds: readonly string[]
	}) {
		if (!Number.isInteger(completionCount) || completionCount < 0) {
			throw new Error('Invalid text completion count')
		}
		validation.assertOptionalTimestamp(firstCompletedAt, 'text first completion timestamp')
		validation.assertOptionalTimestamp(lastCompletedAt, 'text last completion timestamp')
		validation.assertStringArray(lastNewlyKnownWordIds, 'text newly known word ids')
		if (completionCount > 0 && (firstCompletedAt === undefined || lastCompletedAt === undefined)) {
			throw new Error('Completed text must have completion timestamps')
		}

		this.id = id
		this.title = title
		this.content = content
		this.#words = [...words]
		this.#firstCompletedAt = firstCompletedAt
		this.#lastCompletedAt = lastCompletedAt
		this.#completionCount = completionCount
		this.#lastNewlyKnownWordIds = [...lastNewlyKnownWordIds]
	}

	static create({
		id = crypto.randomUUID(),
		title,
		content,
		words = [],
	}: {
		id?: string
		title: string
		content: string
		words?: readonly TextWord[]
	}) {
		validation.assertNonEmptyString(id, 'text id')
		validation.assertNonEmptyString(title, 'text title')
		validation.assertPresentString(content, 'text content')
		validation.assertArray(words, 'text words')
		if (!words.every((word) => word instanceof TextWord)) throw new Error('Invalid text words')

		return new Text({
			id,
			title,
			content,
			words,
			completionCount: 0,
			lastNewlyKnownWordIds: [],
		})
	}

	static reconstitute({
		id,
		title,
		content,
		words,
		firstCompletedAt,
		lastCompletedAt,
		completionCount,
		lastNewlyKnownWordIds,
	}: {
		id: string
		title: string
		content: string
		words: readonly TextWord[]
		firstCompletedAt?: number
		lastCompletedAt?: number
		completionCount: number
		lastNewlyKnownWordIds: readonly string[]
	}) {
		validation.assertNonEmptyString(id, 'text id')
		validation.assertNonEmptyString(title, 'text title')
		validation.assertPresentString(content, 'text content')
		validation.assertArray(words, 'text words')
		if (!words.every((word) => word instanceof TextWord)) throw new Error('Invalid text words')
		validation.assertUniqueIds(words, 'text word')

		return new Text({
			id,
			title,
			content,
			words,
			firstCompletedAt,
			lastCompletedAt,
			completionCount,
			lastNewlyKnownWordIds,
		})
	}

	get words() {
		const words: readonly TextWord[] = [...this.#words]
		return words
	}

	get completed() {
		return this.#completionCount > 0
	}

	get firstCompletedAt() {
		return this.#firstCompletedAt
	}

	get lastCompletedAt() {
		return this.#lastCompletedAt
	}

	get completionCount() {
		return this.#completionCount
	}

	get lastNewlyKnownWordIds() {
		const ids: readonly string[] = [...this.#lastNewlyKnownWordIds]
		return ids
	}

	complete() {
		const occurrences = new Map<Word, number>()
		for (const { word } of this.#words) {
			if (!word) continue
			occurrences.set(word, (occurrences.get(word) ?? 0) + 1)
		}

		const newlyKnownWords = [...occurrences.keys()].filter((word) => word.status === 'unknown')

		for (const [word, count] of occurrences) {
			word.recordCompletion(count)
		}

		this.#lastNewlyKnownWordIds = newlyKnownWords.map((word) => word.id)

		const now = Date.now()
		this.#firstCompletedAt ??= now
		this.#lastCompletedAt = now
		this.#completionCount += 1
	}
}

export class TextWord {
	// container to map ordered Words to Text content
	readonly id: string
	readonly name: string // raw 'word' element from Text eg 'This' or ','
	readonly order: number // ordered position in text content
	readonly kind: TokenKind
	readonly word: Word | undefined

	private constructor({
		id,
		name,
		order,
		word,
	}: {
		id: string
		name: string
		order: number
		word?: Word
	}) {
		this.id = id
		this.name = name
		this.order = order
		this.kind = classifyToken(name)
		this.word = word
	}

	static create({
		id = crypto.randomUUID(),
		name,
		order,
		word,
	}: {
		id?: string
		name: string
		order: number
		word?: Word
	}) {
		validation.assertNonEmptyString(id, 'text word id')
		validation.assertPresentString(name, 'text word name')
		validation.assertOrder(order, 'text word order')
		if (word !== undefined && !(word instanceof Word)) throw new Error('Invalid text word')

		return new TextWord({ id, name, order, word })
	}

	static reconstitute({
		id,
		name,
		order,
		word,
	}: {
		id: string
		name: string
		order: number
		word?: Word
	}) {
		validation.assertNonEmptyString(id, 'text word id')
		validation.assertPresentString(name, 'text word name')
		validation.assertOrder(order, 'text word order')
		if (word !== undefined && !(word instanceof Word)) throw new Error('Invalid text word')

		return new TextWord({ id, name, order, word })
	}
}

export class Word {
	readonly id: string
	readonly name: string
	#status: WordStatus
	#seenCount: number

	private constructor({
		id,
		name,
		status,
		seenCount,
	}: {
		id: string
		name: string
		status: WordStatus
		seenCount: number
	}) {
		if (!Number.isInteger(seenCount) || seenCount < 0) throw new Error('Invalid word seen count')

		this.id = id
		this.name = name.toLowerCase()
		this.#status = status
		this.#seenCount = seenCount
	}

	static create({ id = crypto.randomUUID(), name }: { id?: string; name: string }) {
		validation.assertNonEmptyString(id, 'word id')
		validation.assertNonEmptyString(name, 'word name')

		return new Word({ id, name, status: 'unknown', seenCount: 0 })
	}

	static reconstitute({
		id,
		name,
		status,
		seenCount,
	}: {
		id: string
		name: string
		status: WordStatus
		seenCount: number
	}) {
		validation.assertNonEmptyString(id, 'word id')
		validation.assertNonEmptyString(name, 'word name')
		if (!WORD_STATUSES.includes(status)) throw new Error(`Invalid word status: ${status}`)

		return new Word({ id, name, status, seenCount })
	}

	get status() {
		return this.#status
	}

	get seenCount() {
		return this.#seenCount
	}

	static isWord(raw: string) {
		return /^\p{L}+(?:['’-]\p{L}+)*$/u.test(raw)
	}

	#recordSeen(count = 1) {
		if (!Number.isInteger(count) || count < 0) throw new Error('Invalid seen increment')
		this.#seenCount += count
	}

	recordCompletion(occurrenceCount: number) {
		if (!Number.isInteger(occurrenceCount) || occurrenceCount < 1) {
			throw new Error('Invalid word occurrence count')
		}
		if (this.#status === 'unknown') this.#status = 'known'
		this.#recordSeen(occurrenceCount)
	}

	markAsKnown() {
		if (this.#status === 'known') return
		if (this.#status === 'unknown') this.#recordSeen()
		this.#status = 'known'
	}

	markAsDifficult() {
		if (this.#status === 'difficult') return
		if (this.#status === 'unknown') this.#recordSeen()
		this.#status = 'difficult'
	}

	markAsUnknown() {
		if (this.#status === 'unknown') return
		this.#status = 'unknown'
	}
}
