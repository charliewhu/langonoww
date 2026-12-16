import * as domain from '$lib/domain'
import type { NoValuesSchema, Store } from 'tinybase/with-schemas'
import type { tablesSchema } from './db'

export interface IRepository<T> {
	get(id: string): T | undefined
	save(entity: T): void
}

export class TinybaseRepository implements IRepository<domain.Reader> {
	private db: Store<[typeof tablesSchema, NoValuesSchema]>

	constructor(db: Store<[typeof tablesSchema, NoValuesSchema]>) {
		this.db = db
	}

	get(id: string) {
		// get db reader
		const dbReader = this.db.getRow('readers', id)
		if (!dbReader) throw new Error('No reader')

		// get related objects
		const dbTexts = this.db.getTable('texts')
		const dbWords = this.db.getTable('words')
		const dbTextWords = this.db.getTable('text_words')

		const wordMap = new Map<string, domain.Word>()
		for (const [wordId, wordRow] of Object.entries(dbWords)) {
			wordMap.set(
				wordId,
				domain.Word.reconstitute({
					id: wordId,
					name: wordRow.name ?? '',
					status: (wordRow.status ?? '') as domain.WordStatus,
				}),
			)
		}

		const texts = Object.entries(dbTexts).map(([textId, row]) => {
			const textWords = Object.entries(dbTextWords)
				.filter(([, textWordRow]) => textWordRow.text === textId)
				.sort(([, a], [, b]) => (a.order ?? 0) - (b.order ?? 0))
				.map(([textWordId, textWordRow]) => {
					const wordId = textWordRow.word
					let word: domain.Word | undefined
					if (wordId) {
						word = wordMap.get(wordId)
						if (!word) throw new Error(`Word not found: ${wordId}`)
					}
					return domain.TextWord.reconstitute({
						id: textWordId,
						name: textWordRow.name ?? '',
						order: textWordRow.order as number,
						word,
					})
				})

			return domain.Text.reconstitute({
				id: textId,
				title: row.title ?? '',
				content: row.content ?? '',
				words: textWords,
			})
		})

		return domain.Reader.reconstitute({
			id,
			texts,
			words: Array.from(wordMap.values()),
		})
	}

	save(reader: domain.Reader) {
		// Persist reader
		reader.texts.forEach((t) => {
			// create text
			this.db.setRow('texts', t.id, { reader: reader.id, title: t.title, content: t.content })

			t.words.forEach((w) => {
				// save text_word
				this.db.setRow('text_words', w.id, {
					text: t.id,
					word: w.word ? w.word.id : undefined,
					name: w.name,
					order: w.order,
				})
			})
		})

		reader.words.forEach((w) => {
			this.db.setRow('words', w.id, { reader: reader.id, name: w.name, status: w.status })
		})
		// Handle relationships
	}
}
