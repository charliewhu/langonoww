import * as domain from '#lib/domain'

export const SPANISH_DICTIONARY_SEED_VERSION = 3
export const SPANISH_DICTIONARY_LANGUAGE = 'es'
export const ITALIAN_DICTIONARY_SEED_VERSION = 1
export const ITALIAN_DICTIONARY_LANGUAGE = 'it'

export interface DictionarySource {
	readonly repository: string
	readonly commit: string
	readonly attribution: string
	readonly license: string
}

export interface DictionaryEntry {
	readonly headword: string
	readonly partOfSpeech: string
	readonly frequency: number
	readonly translations: readonly string[]
	readonly forms: readonly string[]
}

export interface DictionarySeed {
	readonly version: number
	readonly language: string
	readonly source: DictionarySource
	readonly entries: readonly DictionaryEntry[]
}

export type SpanishDictionarySource = DictionarySource
export type SpanishDictionaryEntry = DictionaryEntry
export type SpanishDictionarySeed = DictionarySeed
export type ItalianDictionaryEntry = DictionaryEntry
export type ItalianDictionarySeed = DictionarySeed

const PART_OF_SPEECH_LABELS: Readonly<Record<string, string>> = {
	noun: 'n',
	verb: 'v',
	adj: 'adj',
	adv: 'adv',
	name: 'prop',
	intj: 'interj',
	pron: 'pron',
	prep: 'prep',
	conj: 'conj',
	det: 'det',
	num: 'num',
	article: 'art',
	particle: 'part',
	phrase: 'phrase',
}

const GLOSS_BLOCK_PATTERN = /<i[^>]*>([\s\S]*?)<\/i>\s*(?:<br\s*\/?>\s*)?<ol[^>]*>([\s\S]*?)<\/ol>/g
const LIST_ITEM_PATTERN = /<li[^>]*>([\s\S]*?)<\/li>/g

function mapPartOfSpeech(label: string) {
	const normalized = stripHtml(label).replace(/\s+/g, ' ').trim().toLowerCase()
	return PART_OF_SPEECH_LABELS[normalized] ?? normalized
}

function stripHtml(value: string) {
	return value.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
}

function normalizeGloss(rawGloss: string) {
	return stripHtml(rawGloss).replace(/\s+/g, ' ').trim()
}

function parseBlockTranslations(blockHtml: string) {
	const translations: string[] = []
	for (const match of blockHtml.matchAll(LIST_ITEM_PATTERN)) {
		const gloss = normalizeGloss(match[1] ?? '')
		if (gloss) translations.push(gloss)
	}
	return translations
}

interface EntryAccumulator {
	readonly headword: string
	readonly partOfSpeech: string
	readonly translations: string[]
	readonly translationSet: Set<string>
	readonly forms: Set<string>
}

export function convertWiktionaryDictionary({
	tsv,
	language,
	version,
	source,
}: {
	tsv: string
	language: string
	version: number
	source: DictionarySource
}) {
	const entriesByKey = new Map<string, EntryAccumulator>()

	for (const rawLine of tsv.split(/\r?\n/)) {
		const tabIndex = rawLine.indexOf('\t')
		if (tabIndex === -1) continue

		const headwordColumn = rawLine.slice(0, tabIndex)
		const glossColumn = rawLine.slice(tabIndex + 1)
		const [rawHeadword, ...rawForms] = headwordColumn.split('|')
		const headword = (rawHeadword ?? '').trim().toLowerCase()
		if (!headword) continue

		const forms = rawForms
			.map((form) => form.trim().toLowerCase())
			.filter((form) => form.length > 0)

		for (const match of glossColumn.matchAll(GLOSS_BLOCK_PATTERN)) {
			const partOfSpeech = mapPartOfSpeech(match[1] ?? '')
			if (!partOfSpeech) continue

			const translations = parseBlockTranslations(match[2] ?? '')
			if (translations.length === 0) continue

			const key = `${headword}\u0000${partOfSpeech}`
			let accumulator = entriesByKey.get(key)
			if (!accumulator) {
				accumulator = {
					headword,
					partOfSpeech,
					translations: [],
					translationSet: new Set(),
					forms: new Set(),
				}
				entriesByKey.set(key, accumulator)
			}
			for (const translation of translations) {
				if (accumulator.translationSet.has(translation)) continue
				accumulator.translationSet.add(translation)
				accumulator.translations.push(translation)
			}
			for (const form of forms) accumulator.forms.add(form)
		}
	}

	const entries: DictionaryEntry[] = [...entriesByKey.values()]
		.map((accumulator) => ({
			headword: accumulator.headword,
			partOfSpeech: accumulator.partOfSpeech,
			frequency: 0,
			translations: [...accumulator.translations],
			forms: [...accumulator.forms].sort(domain.compareText),
		}))
		.sort(
			(a, b) =>
				domain.compareText(a.headword, b.headword) ||
				domain.compareText(a.partOfSpeech, b.partOfSpeech),
		)

	return {
		version,
		language,
		source,
		entries,
	}
}

export function serializeDictionarySeed(seed: DictionarySeed) {
	return JSON.stringify(seed)
}

export const serializeSpanishDictionarySeed = serializeDictionarySeed
export const serializeItalianDictionarySeed = serializeDictionarySeed
