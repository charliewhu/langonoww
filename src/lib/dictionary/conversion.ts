export const SPANISH_DICTIONARY_SEED_VERSION = 1
export const SPANISH_DICTIONARY_LEMMA_LIMIT = 10000
export const SPANISH_DICTIONARY_LANGUAGE = 'es'

export interface SpanishDictionarySource {
	readonly repository: string
	readonly commit: string
	readonly attribution: string
	readonly license: string
}

export interface SpanishDictionaryEntry {
	readonly headword: string
	readonly partOfSpeech: string
	readonly frequency: number
	readonly translations: readonly string[]
	readonly forms: readonly string[]
}

export interface SpanishDictionarySeed {
	readonly version: number
	readonly language: string
	readonly source: SpanishDictionarySource
	readonly entries: readonly SpanishDictionaryEntry[]
}

interface FrequencyRow {
	readonly headword: string
	readonly count: number
	readonly usage: string
}

function* csvRecords(text: string) {
	let row: string[] = []
	let field = ''
	let inQuotes = false

	for (let index = 0; index < text.length; index += 1) {
		const char = text[index]
		if (inQuotes) {
			if (char === '"') {
				if (text[index + 1] === '"') {
					field += '"'
					index += 1
				} else {
					inQuotes = false
				}
			} else {
				field += char
			}
			continue
		}

		if (char === '"') {
			inQuotes = true
		} else if (char === ',') {
			row.push(field)
			field = ''
		} else if (char === '\n') {
			row.push(field)
			yield row
			row = []
			field = ''
		} else if (char !== '\r') {
			field += char
		}
	}

	if (field.length > 0 || row.length > 0) {
		row.push(field)
		yield row
	}
}

function parseFrequency(csv: string) {
	const rows: FrequencyRow[] = []
	const frequencies = new Map<string, number>()
	const usageForms = new Set<string>()
	let first = true

	for (const record of csvRecords(csv)) {
		if (first) {
			first = false
			if (record[0] === 'count') continue
		}
		if (record.length < 5) continue

		const count = Number(record[0])
		const headword = record[1]?.toLowerCase()
		if (!headword || !Number.isFinite(count) || count < 0) continue

		const usage = record[4] ?? ''
		rows.push({ headword, count, usage })

		for (const entry of usage.split('|')) {
			const separator = entry.indexOf(':')
			if (separator === -1) continue
			const form = entry.slice(separator + 1).toLowerCase()
			if (form) usageForms.add(form)
		}

		const previous = frequencies.get(headword)
		if (previous === undefined || count > previous) {
			frequencies.set(headword, count)
		}
	}

	return { rows, frequencies, usageForms }
}

function normalizeGloss(gloss: string) {
	return gloss.replace(/\s+/g, ' ').trim()
}

function parseDictionary(data: string) {
	const dictionary = new Map<string, Map<string, string[]>>()

	for (const block of data.split('_____\n')) {
		if (!block.trim()) continue
		const lines = block.split(/\r?\n/)
		const headword = lines[0]?.trim().toLowerCase()
		if (!headword) continue

		const byPartOfSpeech = new Map<string, string[]>()
		dictionary.set(headword, byPartOfSpeech)

		let partOfSpeech: string | undefined
		for (const line of lines.slice(1)) {
			if (line.startsWith('pos: ')) {
				partOfSpeech = line.slice('pos: '.length).trim()
				continue
			}
			if (!partOfSpeech || !line.startsWith('  gloss: ')) continue

			const gloss = normalizeGloss(line.slice('  gloss: '.length))
			if (!gloss) continue

			const translations = byPartOfSpeech.get(partOfSpeech) ?? []
			translations.push(gloss)
			byPartOfSpeech.set(partOfSpeech, translations)
		}

		for (const [pos, translations] of byPartOfSpeech) {
			if (translations.length === 0) byPartOfSpeech.delete(pos)
		}
	}

	return dictionary
}

function compareText(a: string, b: string) {
	return a < b ? -1 : a > b ? 1 : 0
}

export function convertSpanishDictionary({
	frequencyCsv,
	allFormsCsv,
	esEnData,
	source,
	version = SPANISH_DICTIONARY_SEED_VERSION,
	lemmaLimit = SPANISH_DICTIONARY_LEMMA_LIMIT,
}: {
	frequencyCsv: string
	allFormsCsv: string
	esEnData: string
	source: SpanishDictionarySource
	version?: number
	lemmaLimit?: number
}): SpanishDictionarySeed {
	const { rows, frequencies, usageForms } = parseFrequency(frequencyCsv)
	const dictionary = parseDictionary(esEnData)

	const candidates = new Set<string>()
	for (const row of rows) {
		const byPartOfSpeech = dictionary.get(row.headword)
		if (!byPartOfSpeech) continue
		if ([...byPartOfSpeech.values()].some((translations) => translations.length > 0)) {
			candidates.add(row.headword)
		}
	}

	const selected = [...candidates]
		.sort((a, b) => (frequencies.get(b) ?? 0) - (frequencies.get(a) ?? 0) || compareText(a, b))
		.slice(0, Math.max(0, lemmaLimit))
	const selectedSet = new Set(selected)

	const entries: {
		headword: string
		partOfSpeech: string
		frequency: number
		translations: string[]
		forms: string[]
	}[] = []
	const entriesByLemma = new Map<string, typeof entries>()

	for (const headword of selected) {
		const byPartOfSpeech = dictionary.get(headword)
		if (!byPartOfSpeech) continue
		const lemmaEntries: typeof entries = []

		for (const [partOfSpeech, translations] of byPartOfSpeech) {
			if (translations.length === 0) continue
			const entry = {
				headword,
				partOfSpeech,
				frequency: frequencies.get(headword) ?? 0,
				translations: [...new Set(translations)],
				forms: [] as string[],
			}
			entries.push(entry)
			lemmaEntries.push(entry)
		}

		entriesByLemma.set(headword, lemmaEntries)
	}

	for (const record of csvRecords(allFormsCsv)) {
		if (record.length !== 3) continue
		const [rawForm, partOfSpeech, rawLemma] = record
		const form = rawForm?.toLowerCase()
		const lemma = rawLemma?.toLowerCase()
		if (!form || !lemma || form === 'form' || lemma === 'lemma') continue
		if (!selectedSet.has(lemma) || !usageForms.has(form)) continue

		const lemmaEntries = entriesByLemma.get(lemma)
		if (!lemmaEntries) continue
		const matching = lemmaEntries.filter((entry) => entry.partOfSpeech === partOfSpeech)
		const targets = matching.length > 0 ? matching : lemmaEntries
		for (const entry of targets) entry.forms.push(form)
	}

	for (const entry of entries) {
		entry.forms = [...new Set(entry.forms)].sort(compareText)
	}

	entries.sort(
		(a, b) => compareText(a.headword, b.headword) || compareText(a.partOfSpeech, b.partOfSpeech),
	)

	return {
		version,
		language: SPANISH_DICTIONARY_LANGUAGE,
		source,
		entries,
	}
}

export function serializeSpanishDictionarySeed(seed: SpanishDictionarySeed) {
	return JSON.stringify(seed)
}
