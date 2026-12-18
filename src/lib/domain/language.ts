import { assertNonEmptyString } from './validation'

export class Language {
	readonly code: string
	readonly name: string

	constructor({ code, name }: { code: string; name: string }) {
		assertNonEmptyString(code, 'language code')
		assertNonEmptyString(name, 'language name')
		this.code = code
		this.name = name
	}
}

export class Translation {
	readonly text: string
	readonly partOfSpeech: string

	constructor({ text, partOfSpeech }: { text: string; partOfSpeech: string }) {
		assertNonEmptyString(text, 'translation text')
		assertNonEmptyString(partOfSpeech, 'translation part of speech')
		this.text = text
		this.partOfSpeech = partOfSpeech
	}

	format() {
		return `${this.text} (${this.partOfSpeech})`
	}
}
