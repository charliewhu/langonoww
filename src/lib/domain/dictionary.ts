import * as reader from '#lib/domain/reader'
import * as validation from '#lib/domain/validation'

export class Language {
	readonly code: string
	readonly name: string

	constructor({ code, name }: { code: string; name: string }) {
		validation.assertNonEmptyString(code, 'language code')
		validation.assertNonEmptyString(name, 'language name')
		this.code = code
		this.name = name
	}
}

export class Translation {
	readonly text: string
	readonly partOfSpeech: string

	constructor({ text, partOfSpeech }: { text: string; partOfSpeech: string }) {
		validation.assertNonEmptyString(text, 'translation text')
		validation.assertNonEmptyString(partOfSpeech, 'translation part of speech')
		this.text = text
		this.partOfSpeech = partOfSpeech
	}

	format() {
		return `${this.text} (${this.partOfSpeech})`
	}
}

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
	validation.assertNonEmptyString(headword, 'dictionary headword')
	validation.assertNonEmptyString(partOfSpeech, 'dictionary part of speech')
	if (typeof frequency !== 'number' || !Number.isFinite(frequency) || frequency < 0) {
		throw new Error('Invalid dictionary frequency')
	}
	validation.assertStringArray(forms, 'dictionary forms')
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
		validation.assertArray(translations, 'dictionary translations')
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
		validation.assertArray(translations, 'dictionary translations')
		validation.assertStringArray(translations, 'dictionary translations')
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
		language: currentLanguage,
		entries,
	}: {
		language: Language
		entries: readonly DictionaryEntry[]
	}) {
		this.language = currentLanguage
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
		language: currentLanguage,
		entries,
	}: {
		language: Language
		entries: readonly DictionaryEntry[]
	}) {
		if (!(currentLanguage instanceof Language)) {
			throw new Error('Invalid dictionary language')
		}
		validation.assertArray(entries, 'dictionary entries')
		if (!entries.every((entry) => entry instanceof DictionaryEntry)) {
			throw new Error('Invalid dictionary entries')
		}

		return new Dictionary({ language: currentLanguage, entries })
	}

	lookup(word: string) {
		const normalised = word.toLowerCase()
		if (!normalised) return []

		const matches = this.findMatches(normalised)
		if (matches.length > 0) return matches

		const apostropheIndex = Math.max(normalised.lastIndexOf("'"), normalised.lastIndexOf('’'))
		if (apostropheIndex === -1) return []

		const suffix = normalised.slice(apostropheIndex + 1)
		if (!suffix) return []
		return this.findMatches(suffix)
	}

	private findMatches(form: string) {
		const matches = [...(this.entriesByForm.get(form) ?? [])]
		matches.sort(
			(a, b) =>
				b.frequency - a.frequency ||
				reader.compareText(a.headword, b.headword) ||
				reader.compareText(a.partOfSpeech, b.partOfSpeech),
		)
		return matches
	}
}
