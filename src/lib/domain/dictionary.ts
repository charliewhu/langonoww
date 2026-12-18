import { compareText } from '#lib/compareText'
import { Language, Translation } from './language'
import { assertArray, assertNonEmptyString, assertStringArray } from './validation'

function assertEntryFields({
	headword,
	partOfSpeech,
	frequency,
	forms,
}: {
	headword: string
	partOfSpeech: string
	frequency: number
	forms: readonly string[]
}) {
	assertNonEmptyString(headword, 'dictionary headword')
	assertNonEmptyString(partOfSpeech, 'dictionary part of speech')
	if (typeof frequency !== 'number' || !Number.isFinite(frequency) || frequency < 0) {
		throw new Error('Invalid dictionary frequency')
	}
	assertStringArray(forms, 'dictionary forms')
}

export class DictionaryEntry {
	readonly headword: string
	readonly partOfSpeech: string
	readonly frequency: number
	readonly translations: readonly Translation[]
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
		translations: readonly Translation[]
		forms: readonly string[]
	}) {
		this.headword = headword.toLowerCase()
		this.partOfSpeech = partOfSpeech
		this.frequency = frequency
		this.translations = [...translations]
		this.forms = [...new Set(forms.map((form) => form.toLowerCase()))]
	}

	static create({
		headword,
		partOfSpeech,
		frequency,
		translations,
		forms = [],
	}: {
		headword: string
		partOfSpeech: string
		frequency: number
		translations: readonly Translation[]
		forms?: readonly string[]
	}) {
		assertEntryFields({ headword, partOfSpeech, frequency, forms })
		assertArray(translations, 'dictionary translations')
		if (!translations.every((translation) => translation instanceof Translation)) {
			throw new Error('Invalid dictionary translations')
		}
		if (translations.length === 0) throw new Error('Invalid dictionary translations')

		return new DictionaryEntry({ headword, partOfSpeech, frequency, translations, forms })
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
		assertEntryFields({ headword, partOfSpeech, frequency, forms })
		assertArray(translations, 'dictionary translations')
		assertStringArray(translations, 'dictionary translations')
		if (translations.length === 0) throw new Error('Invalid dictionary translations')

		return new DictionaryEntry({
			headword,
			partOfSpeech,
			frequency,
			translations: translations.map((text) => new Translation({ text, partOfSpeech })),
			forms,
		})
	}
}

export class Dictionary {
	readonly language: Language
	readonly entries: readonly DictionaryEntry[]
	private readonly entriesByForm: ReadonlyMap<string, readonly DictionaryEntry[]>

	private constructor({
		language,
		entries,
	}: {
		language: Language
		entries: readonly DictionaryEntry[]
	}) {
		this.language = language
		this.entries = [...entries]

		const entriesByForm = new Map<string, DictionaryEntry[]>()
		for (const entry of this.entries) {
			for (const form of new Set([entry.headword, ...entry.forms])) {
				const matches = entriesByForm.get(form) ?? []
				matches.push(entry)
				entriesByForm.set(form, matches)
			}
		}
		this.entriesByForm = entriesByForm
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
		if (!(language instanceof Language)) {
			throw new Error('Invalid dictionary language')
		}
		assertArray(entries, 'dictionary entries')
		if (!entries.every((entry) => entry instanceof DictionaryEntry)) {
			throw new Error('Invalid dictionary entries')
		}

		return new Dictionary({ language, entries })
	}

	lookup(word: string) {
		const normalised = word.toLowerCase()
		if (!normalised) return []

		const matches = [...(this.entriesByForm.get(normalised) ?? [])]
		matches.sort(
			(a, b) =>
				b.frequency - a.frequency ||
				compareText(a.headword, b.headword) ||
				compareText(a.partOfSpeech, b.partOfSpeech),
		)
		return matches
	}
}
