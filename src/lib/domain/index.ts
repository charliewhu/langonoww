export type WordStatus = 'known' | 'unknown' | 'difficult'

export type TokenKind = 'word' | 'whitespace' | 'newline' | 'punctuation'

export interface Token {
	readonly kind: TokenKind
	readonly value: string
}

const WORD_STATUSES: readonly WordStatus[] = ['known', 'unknown', 'difficult']

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
	if (typeof value !== 'string' || value.trim() === '') {
		throw new Error(`Invalid ${field}`)
	}
}

function assertPresentString(value: unknown, field: string): asserts value is string {
	if (typeof value !== 'string' || value.length === 0) {
		throw new Error(`Invalid ${field}`)
	}
}

function assertArray(value: unknown, field: string): asserts value is readonly unknown[] {
	if (!Array.isArray(value)) {
		throw new Error(`Invalid ${field}`)
	}
}

function assertUniqueIds(items: readonly { id: string }[], field: string) {
	const ids = new Set<string>()
	for (const item of items) {
		if (ids.has(item.id)) throw new Error(`Duplicate ${field} id: ${item.id}`)
		ids.add(item.id)
	}
}

export const DEFAULT_USER_ID = '1'
export const DEFAULT_LANGUAGE_CODE = 'es'

export class User {
	readonly id: string

	private constructor(id: string) {
		this.id = id
	}

	static create(id: string = crypto.randomUUID()) {
		assertNonEmptyString(id, 'user id')
		return new User(id)
	}

	static reconstitute({ id }: { id: string }) {
		assertNonEmptyString(id, 'user id')
		return new User(id)
	}
}

export class Language {
	readonly code: string
	readonly name: string

	private constructor({ code, name }: { code: string; name: string }) {
		this.code = code
		this.name = name
	}

	static create({ code, name }: { code: string; name: string }) {
		assertNonEmptyString(code, 'language code')
		assertNonEmptyString(name, 'language name')
		return new Language({ code, name })
	}

	static reconstitute({ code, name }: { code: string; name: string }) {
		return Language.create({ code, name })
	}

	static catalog(): readonly Language[] {
		return LANGUAGE_CATALOG
	}

	static find(code: string) {
		return LANGUAGE_CATALOG.find((language) => language.code === code)
	}
}

const SPANISH_LANGUAGE = Language.reconstitute({ code: DEFAULT_LANGUAGE_CODE, name: 'Spanish' })
const LANGUAGE_CATALOG = Object.freeze([SPANISH_LANGUAGE])
const DEFAULT_USER = User.reconstitute({ id: DEFAULT_USER_ID })

export function readerIdFor(userId: string, languageCode: string) {
	assertNonEmptyString(userId, 'user id')
	assertNonEmptyString(languageCode, 'language code')
	return `${userId}:${languageCode}`
}

export const DEFAULT_READER_ID = readerIdFor(DEFAULT_USER_ID, DEFAULT_LANGUAGE_CODE)

function compareText(a: string, b: string) {
	return a < b ? -1 : a > b ? 1 : 0
}

export class DictionaryEntry {
	readonly headword: string
	readonly partOfSpeech: string
	readonly frequency: number
	readonly translations: readonly string[]
	readonly forms: readonly string[]

	private constructor({
		headword,
		partOfSpeech,
		frequency,
		translations,
		forms,
	}: {
		headword: string
		partOfSpeech: string
		frequency: number
		translations: readonly string[]
		forms: readonly string[]
	}) {
		this.headword = headword.toLowerCase()
		this.partOfSpeech = partOfSpeech
		this.frequency = frequency
		this.translations = Object.freeze([...translations])
		this.forms = Object.freeze([...new Set(forms.map((form) => form.toLowerCase()))])
	}

	static create(input: {
		headword: string
		partOfSpeech: string
		frequency: number
		translations: readonly string[]
		forms?: readonly string[]
	}) {
		return DictionaryEntry.reconstitute(input)
	}

	static reconstitute({
		headword,
		partOfSpeech,
		frequency,
		translations,
		forms = [],
	}: {
		headword: string
		partOfSpeech: string
		frequency: number
		translations: readonly string[]
		forms?: readonly string[]
	}) {
		assertNonEmptyString(headword, 'dictionary headword')
		assertNonEmptyString(partOfSpeech, 'dictionary part of speech')
		if (typeof frequency !== 'number' || !Number.isFinite(frequency) || frequency < 0) {
			throw new Error('Invalid dictionary frequency')
		}
		assertArray(translations, 'dictionary translations')
		assertStringArray(translations, 'dictionary translations')
		if (translations.length === 0) throw new Error('Invalid dictionary translations')
		assertStringArray(forms, 'dictionary forms')

		return new DictionaryEntry({ headword, partOfSpeech, frequency, translations, forms })
	}
}

export class Dictionary {
	readonly language: Language
	readonly entries: readonly DictionaryEntry[]

	private constructor({
		language,
		entries,
	}: {
		language: Language
		entries: readonly DictionaryEntry[]
	}) {
		this.language = language
		this.entries = Object.freeze([...entries])
	}

	static create(input: { language: Language; entries: readonly DictionaryEntry[] }) {
		return Dictionary.reconstitute(input)
	}

	static reconstitute({
		language,
		entries,
	}: {
		language: Language
		entries: readonly DictionaryEntry[]
	}) {
		if (!(language instanceof Language)) throw new Error('Invalid dictionary language')
		assertArray(entries, 'dictionary entries')
		if (!entries.every((entry) => entry instanceof DictionaryEntry)) {
			throw new Error('Invalid dictionary entries')
		}

		return new Dictionary({ language, entries })
	}

	lookup(word: string) {
		const normalised = word.toLowerCase()
		if (!normalised) return Object.freeze([])

		const matches = this.entries.filter(
			(entry) => entry.headword === normalised || entry.forms.includes(normalised),
		)
		matches.sort(
			(a, b) =>
				b.frequency - a.frequency ||
				compareText(a.headword, b.headword) ||
				compareText(a.partOfSpeech, b.partOfSpeech),
		)
		return Object.freeze(matches)
	}
}

export class Translation {
	readonly text: string
	readonly partOfSpeech: string

	private constructor({ text, partOfSpeech }: { text: string; partOfSpeech: string }) {
		this.text = text
		this.partOfSpeech = partOfSpeech
	}

	static create(input: { text: string; partOfSpeech: string }) {
		return Translation.reconstitute(input)
	}

	static reconstitute({ text, partOfSpeech }: { text: string; partOfSpeech: string }) {
		assertNonEmptyString(text, 'translation text')
		assertNonEmptyString(partOfSpeech, 'translation part of speech')
		return new Translation({ text, partOfSpeech })
	}

	format() {
		return `${this.text} (${this.partOfSpeech})`
	}
}

export class Reader {
	readonly id: string
	readonly user: User
	readonly language: Language
	#texts: Text[]
	#words: Word[]

	private constructor({
		user,
		language,
		texts,
		words,
	}: {
		user: User
		language: Language
		texts: readonly Text[]
		words: readonly Word[]
	}) {
		this.user = user
		this.language = language
		this.id = readerIdFor(user.id, language.code)
		this.#texts = [...texts]
		this.#words = [...words]
	}

	static create({
		user = DEFAULT_USER,
		language = SPANISH_LANGUAGE,
	}: {
		user?: User
		language?: Language
	} = {}) {
		if (!(user instanceof User)) throw new Error('Invalid reader user')
		if (!(language instanceof Language)) throw new Error('Invalid reader language')

		return new Reader({ user, language, texts: [], words: [] })
	}

	static reconstitute({
		user,
		language,
		texts,
		words,
	}: {
		user: User
		language: Language
		texts: readonly Text[]
		words: readonly Word[]
	}) {
		if (!(user instanceof User)) throw new Error('Invalid reader user')
		if (!(language instanceof Language)) throw new Error('Invalid reader language')
		assertArray(texts, 'reader texts')
		assertArray(words, 'reader words')
		if (!texts.every((text) => text instanceof Text)) throw new Error('Invalid reader texts')
		if (!words.every((word) => word instanceof Word)) throw new Error('Invalid reader words')
		assertUniqueIds(texts, 'text')
		assertUniqueIds(words, 'word')

		return new Reader({ user, language, texts, words })
	}

	addText({ id, title, content }: { id?: string; title: string; content: string }) {
		assertNonEmptyString(title, 'text title')
		assertPresentString(content, 'text content')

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

	get texts(): readonly Text[] {
		return Object.freeze([...this.#texts])
	}

	get words(): readonly Word[] {
		return Object.freeze([...this.#words])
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

export function tokenize(content: string): Token[] {
	return content
		.split(/(?=[\s:;,!?."()<>])|(?<=[\s:;,!?."()<>])/)
		.filter(Boolean)
		.map((value) => ({ kind: classifyToken(value), value }))
}

function classifyToken(raw: string): TokenKind {
	if (raw === '\n') return 'newline'
	if (/^\s+$/.test(raw)) return 'whitespace'
	if (Word.isWord(raw)) return 'word'
	return 'punctuation'
}

export interface TextCompletionOutcome {
	readonly newlyKnownCount: number
	readonly newlyKnownWords: readonly Word[]
	readonly remainingDifficultCount: number
	readonly unfamiliarPercentage: number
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
		completionCount = 0,
		lastNewlyKnownWordIds = [],
	}: {
		id: string
		title: string
		content: string
		words: readonly TextWord[]
		firstCompletedAt?: number
		lastCompletedAt?: number
		completionCount?: number
		lastNewlyKnownWordIds?: readonly string[]
	}) {
		if (!Number.isInteger(completionCount) || completionCount < 0) {
			throw new Error('Invalid text completion count')
		}
		assertOptionalTimestamp(firstCompletedAt, 'text first completion timestamp')
		assertOptionalTimestamp(lastCompletedAt, 'text last completion timestamp')
		assertStringArray(lastNewlyKnownWordIds, 'text newly known word ids')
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
		assertNonEmptyString(id, 'text id')
		assertNonEmptyString(title, 'text title')
		assertPresentString(content, 'text content')
		assertArray(words, 'text words')
		if (!words.every((word) => word instanceof TextWord)) throw new Error('Invalid text words')

		return new Text({ id, title, content, words })
	}

	static reconstitute({
		id,
		title,
		content,
		words,
		firstCompletedAt,
		lastCompletedAt,
		completionCount = 0,
		lastNewlyKnownWordIds = [],
	}: {
		id: string
		title: string
		content: string
		words: readonly TextWord[]
		firstCompletedAt?: number
		lastCompletedAt?: number
		completionCount?: number
		lastNewlyKnownWordIds?: readonly string[]
	}) {
		assertNonEmptyString(id, 'text id')
		assertNonEmptyString(title, 'text title')
		assertPresentString(content, 'text content')
		assertArray(words, 'text words')
		if (!words.every((word) => word instanceof TextWord)) throw new Error('Invalid text words')
		assertUniqueIds(words, 'text word')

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

	get words(): readonly TextWord[] {
		return Object.freeze([...this.#words])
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

	get lastNewlyKnownWordIds(): readonly string[] {
		return Object.freeze([...this.#lastNewlyKnownWordIds])
	}

	get lastCompletionOutcome(): TextCompletionOutcome {
		const wordsById = new Map<string, Word>()
		for (const { word } of this.#words) {
			if (word && !wordsById.has(word.id)) wordsById.set(word.id, word)
		}
		const newlyKnownWords = this.#lastNewlyKnownWordIds.flatMap((id) => {
			const word = wordsById.get(id)
			return word ? [word] : []
		})

		return {
			newlyKnownCount: newlyKnownWords.length,
			newlyKnownWords: Object.freeze(newlyKnownWords),
			remainingDifficultCount: Array.from(wordsById.values()).filter(
				(word) => word.status === 'difficult',
			).length,
			unfamiliarPercentage: this.unfamiliarPercentage,
		}
	}

	get unfamiliarCount() {
		return this.#words.filter(({ word }) => word && word.status !== 'known').length
	}

	get unfamiliarPercentage() {
		const wordOccurrences = this.#words.filter(({ word }) => word).length
		if (wordOccurrences === 0) return 0

		return Math.round((this.unfamiliarCount / wordOccurrences) * 100)
	}

	complete(): TextCompletionOutcome {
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

		return this.lastCompletionOutcome
	}
}

function assertOptionalTimestamp(
	value: unknown,
	field: string,
): asserts value is number | undefined {
	if (value === undefined) return
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new Error(`Invalid ${field}`)
	}
}

function assertStringArray(value: unknown, field: string): asserts value is readonly string[] {
	if (
		!Array.isArray(value) ||
		!value.every((item) => typeof item === 'string' && item.length > 0)
	) {
		throw new Error(`Invalid ${field}`)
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
		assertNonEmptyString(id, 'text word id')
		assertPresentString(name, 'text word name')
		assertOrder(order, 'text word order')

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
		assertNonEmptyString(id, 'text word id')
		assertPresentString(name, 'text word name')
		assertOrder(order, 'text word order')
		if (word !== undefined && !(word instanceof Word)) throw new Error('Invalid text word')

		return new TextWord({ id, name, order, word })
	}
}

function assertOrder(order: unknown, field: string): asserts order is number {
	if (typeof order !== 'number' || !Number.isInteger(order) || order < 0) {
		throw new Error(`Invalid ${field}`)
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
		seenCount = 0,
	}: {
		id: string
		name: string
		status: WordStatus
		seenCount?: number
	}) {
		if (!Number.isInteger(seenCount) || seenCount < 0) throw new Error('Invalid word seen count')

		this.id = id
		this.name = name.toLowerCase()
		this.#status = status
		this.#seenCount = seenCount
	}

	static create({ id = crypto.randomUUID(), name }: { id?: string; name: string }) {
		assertNonEmptyString(id, 'word id')
		assertNonEmptyString(name, 'word name')

		return new Word({ id, name, status: 'unknown' })
	}

	static reconstitute({
		id,
		name,
		status,
		seenCount = 0,
	}: {
		id: string
		name: string
		status: WordStatus
		seenCount?: number
	}) {
		assertNonEmptyString(id, 'word id')
		assertNonEmptyString(name, 'word name')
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
