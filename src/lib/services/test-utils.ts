import * as domain from '#lib/domain'
import type { IDictionaryRepository, IRepository, IUnitOfWork } from '#lib/services'

function cloneWord(word: domain.Word) {
	return domain.Word.reconstitute({
		id: word.id,
		name: word.name,
		status: word.status,
		seenCount: word.seenCount,
	})
}

function cloneReader(reader: domain.Reader) {
	const words = reader.words.map(cloneWord)
	const wordsById = new Map(words.map((word) => [word.id, word]))

	const texts = reader.texts.map((text) =>
		domain.Text.reconstitute({
			id: text.id,
			title: text.title,
			content: text.content,
			firstCompletedAt: text.firstCompletedAt,
			lastCompletedAt: text.lastCompletedAt,
			completionCount: text.completionCount,
			lastNewlyKnownWordIds: text.lastNewlyKnownWordIds,
			words: text.words.map((textWord) => {
				const sourceWord = textWord.word
				const word = sourceWord
					? (wordsById.get(sourceWord.id) ?? cloneWord(sourceWord))
					: undefined

				return domain.TextWord.reconstitute({
					id: textWord.id,
					name: textWord.name,
					order: textWord.order,
					word,
				})
			}),
		}),
	)

	return domain.Reader.reconstitute({
		user: reader.user,
		language: reader.language,
		texts,
		words,
	})
}

export class MockRepository<T> implements IRepository<T> {
	private items = new Map<string, T>()

	constructor(private clone: (item: T) => T = (item) => item) {}

	get(id: string) {
		const item = this.items.get(id)
		return item
	}

	save(entity: T) {
		if (entity && typeof entity === 'object' && 'id' in entity && typeof entity.id === 'string') {
			this.items.set(entity.id, entity)
		}
	}

	getAll() {
		return Array.from(this.items.values())
	}

	snapshot() {
		return new Map<string, T>(Array.from(this.items, ([id, item]) => [id, this.clone(item)]))
	}

	restore(snapshot: Map<string, T>) {
		this.items = new Map(snapshot)
	}

	clear(): void {
		this.items.clear()
	}
}

export class MockDictionaryRepository implements IDictionaryRepository {
	private dictionaries = new Map<string, domain.Dictionary>()

	get(language: domain.Language) {
		return this.dictionaries.get(language.code)
	}

	save(dictionary: domain.Dictionary) {
		this.dictionaries.set(dictionary.language.code, dictionary)
	}
}

export class MockUnitOfWork implements IUnitOfWork {
	readers: MockRepository<domain.Reader>
	dictionaries: MockDictionaryRepository
	private active = false
	private committed = false

	constructor() {
		this.readers = new MockRepository<domain.Reader>(cloneReader)
		this.dictionaries = new MockDictionaryRepository()
	}

	async execute<T>(work: (uow: IUnitOfWork) => Promise<T>) {
		const snapshot = this.readers.snapshot()
		this.active = true
		this.committed = false

		try {
			const result = await work(this)
			if (!this.committed) this.readers.restore(snapshot)
			return result
		} catch (error) {
			this.readers.restore(snapshot)
			throw error
		} finally {
			this.active = false
			this.committed = false
		}
	}

	async commit() {
		if (!this.active) return
		this.committed = true
	}
}
