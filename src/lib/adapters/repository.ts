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
			languages: dbLanguages = {},
			readers: dbReaders = {},
			texts: dbTexts = {},
			words: dbWords = {},
			text_words: dbTextWords = {},
		} = this.tables.current

		const readerRow = dbReaders[id]
		if (!readerRow) throw new Error('No reader')

		const userId = readerRow.user
		if (!userId) throw new Error('Invalid reader user')

		const languageCode = readerRow.language
		if (!languageCode) throw new Error('Invalid reader language')

		const languageRow = dbLanguages[languageCode]
		const language = languageRow
			? domain.Language.reconstitute({
					code: languageRow.code ?? languageCode,
					name: languageRow.name ?? '',
				})
			: domain.Language.find(languageCode)
		if (!language) throw new Error('Invalid reader language')

		const user = domain.User.reconstitute({ id: userId })

		const wordMap = new Map<string, domain.Word>()
		for (const [wordId, wordRow] of Object.entries(dbWords)) {
			if (wordRow.reader !== id) continue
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

		const texts = Object.entries(dbTexts)
			.filter(([, row]) => row.reader === id)
			.map(([textId, row]) => {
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
			user,
			language,
			texts,
			words: Array.from(wordMap.values()),
		})
	}

	save(reader: domain.Reader) {
		if (!this.db.hasRow('users', reader.user.id)) {
			this.db.setRow('users', reader.user.id, { id: reader.user.id })
		}
		if (!this.db.hasRow('languages', reader.language.code)) {
			this.db.setRow('languages', reader.language.code, {
				code: reader.language.code,
				name: reader.language.name,
			})
		}
		this.db.setRow('readers', reader.id, {
			id: reader.id,
			user: reader.user.id,
			language: reader.language.code,
		})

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
