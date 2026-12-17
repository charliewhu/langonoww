import * as domain from '#lib/domain'
import type { IRepository } from '#lib/services'
import type { Store, Tables } from 'tinybase/with-schemas'
import type { TinybaseSchema } from './tinybase'
import type { tablesSchema } from './db'

type Schema = TinybaseSchema
export type TablesHandle = { readonly current: Tables<typeof tablesSchema> }

function parseWordIds(raw: unknown): string[] {
	if (typeof raw !== 'string' || raw.length === 0) return []
	try {
		const parsed: unknown = JSON.parse(raw)
		if (Array.isArray(parsed) && parsed.every((id) => typeof id === 'string')) {
			return parsed
		}
	} catch {
		// malformed legacy value: treat as no recorded words
	}
	return []
}

export class TinybaseRepository implements IRepository<domain.Reader> {
	private db: Store<Schema>
	private tables: TablesHandle

	constructor(db: Store<Schema>, tables: TablesHandle) {
		this.db = db
		this.tables = tables
	}

	get(id: string) {
		const {
			readers: dbReaders = {},
			texts: dbTexts = {},
			words: dbWords = {},
			text_words: dbTextWords = {},
		} = this.tables.current

		if (!dbReaders[id]) throw new Error('No reader')

		const wordMap = new Map<string, domain.Word>()
		for (const [wordId, wordRow] of Object.entries(dbWords)) {
			wordMap.set(
				wordId,
				domain.Word.reconstitute({
					id: wordId,
					name: wordRow.name ?? '',
					status: (wordRow.status ?? '') as domain.WordStatus,
					seenCount: wordRow.seen ?? 0,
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
				firstCompletedAt: row.firstCompletedAt,
				lastCompletedAt: row.lastCompletedAt,
				completionCount: row.completionCount ?? 0,
				lastNewlyKnownWordIds: parseWordIds(row.lastNewlyKnownWordIds),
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
			this.db.setRow('texts', t.id, {
				reader: reader.id,
				title: t.title,
				content: t.content,
				firstCompletedAt: t.firstCompletedAt,
				lastCompletedAt: t.lastCompletedAt,
				completionCount: t.completionCount,
				lastNewlyKnownWordIds: JSON.stringify(t.lastNewlyKnownWordIds),
			})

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
			this.db.setRow('words', w.id, {
				reader: reader.id,
				name: w.name,
				status: w.status,
				seen: w.seenCount,
			})
		})
		// Handle relationships
	}
}
