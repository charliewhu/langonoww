import * as domain from '#lib/domain'
import type { IReaderRepository } from '#lib/services/ports'
import type { MergeableStore } from 'tinybase/with-schemas'
import type { ReadingTables, ReadingTinybaseSchema } from '#lib/adapters/reading/reactiveTables'
import * as parseStringArray from '#lib/adapters/store/parseStringArray'

class TinybaseRepository implements IReaderRepository {
	private store: MergeableStore<ReadingTinybaseSchema>
	private readTables: () => ReadingTables

	constructor(
		store: MergeableStore<ReadingTinybaseSchema>,
		readTables: () => ReadingTables = () => store.getTables(),
	) {
		this.store = store
		this.readTables = readTables
	}

	get(id: string) {
		const {
			languages: dbLanguages = {},
			readers: dbReaders = {},
			texts: dbTexts = {},
			words: dbWords = {},
			text_words: dbTextWords = {},
		} = this.readTables()

		const readerRow = dbReaders[id]
		if (!readerRow) return undefined

		const userId = readerRow.user
		if (!userId) throw new Error('Invalid reader user')

		const languageCode = readerRow.language
		if (!languageCode) throw new Error('Invalid reader language')

		const languageRow = dbLanguages[languageCode]
		if (!languageRow) throw new Error('Invalid reader language')
		const language = new domain.Language({
			code: languageRow.code ?? languageCode,
			name: languageRow.name ?? '',
		})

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
					seenCount: wordRow.seen,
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

				const lastNewlyKnownWordIds = parseStringArray.parseStringArray(row.lastNewlyKnownWordIds)
				if (lastNewlyKnownWordIds === undefined) {
					throw new Error('Invalid text newly known word ids')
				}

				return domain.Text.reconstitute({
					id: textId,
					title: row.title ?? '',
					content: row.content ?? '',
					words: textWords,
					firstCompletedAt: row.firstCompletedAt,
					lastCompletedAt: row.lastCompletedAt,
					completionCount: row.completionCount,
					lastNewlyKnownWordIds,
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
		if (!this.store.hasRow('users', reader.user.id)) {
			this.store.setRow('users', reader.user.id, { id: reader.user.id })
		}
		if (!this.store.hasRow('languages', reader.language.code)) {
			this.store.setRow('languages', reader.language.code, {
				code: reader.language.code,
				name: reader.language.name,
			})
		}
		this.store.setRow('readers', reader.id, {
			id: reader.id,
			user: reader.user.id,
			language: reader.language.code,
		})

		// Persist reader
		reader.texts.forEach((t) => {
			// create text
			this.store.setRow('texts', t.id, {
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
				this.store.setRow('text_words', w.id, {
					text: t.id,
					word: w.word ? w.word.id : undefined,
					name: w.name,
					order: w.order,
				})
			})
		})

		reader.words.forEach((w) => {
			this.store.setRow('words', w.id, {
				reader: reader.id,
				name: w.name,
				status: w.status,
				seen: w.seenCount,
			})
		})
		// Handle relationships
	}
}

export function createReaderRepository(
	store: MergeableStore<ReadingTinybaseSchema>,
	readTables?: () => ReadingTables,
) {
	return new TinybaseRepository(store, readTables)
}
