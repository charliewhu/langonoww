import type { ItalianDictionaryEntry, SpanishDictionaryEntry } from '#lib/dictionary/conversion'

export const dictionaryFixtureEntries = {
	hola: {
		headword: 'hola',
		partOfSpeech: 'interj',
		frequency: 600,
		translations: ['hello', 'hi'],
		forms: ['hola'],
	},
	amigo: {
		headword: 'amigo',
		partOfSpeech: 'n',
		frequency: 500,
		translations: ['friend'],
		forms: ['amigo', 'amigos'],
	},
	venir: {
		headword: 'venir',
		partOfSpeech: 'v',
		frequency: 900,
		translations: ['to come'],
		forms: ['venir', 'vino'],
	},
	vino: {
		headword: 'vino',
		partOfSpeech: 'n',
		frequency: 100,
		translations: ['wine'],
		forms: ['vino', 'vinos'],
	},
} as const satisfies Record<string, SpanishDictionaryEntry>

export const italianDictionaryFixtureEntries = {
	uomo: {
		headword: 'uomo',
		partOfSpeech: 'n',
		frequency: 0,
		translations: ['man'],
		forms: ['uomo', 'uomini'],
	},
	parlare: {
		headword: 'parlare',
		partOfSpeech: 'v',
		frequency: 0,
		translations: ['to speak'],
		forms: ['parlare', 'parla', 'parlano'],
	},
	amico: {
		headword: 'amico',
		partOfSpeech: 'n',
		frequency: 0,
		translations: ['friend'],
		forms: ['amica', 'amiche', 'amici', 'amico'],
	},
	acqua: {
		headword: 'acqua',
		partOfSpeech: 'n',
		frequency: 0,
		translations: ['water'],
		forms: ['acqua', 'acque'],
	},
} as const satisfies Record<string, ItalianDictionaryEntry>

const fixtureSource = {
	repository: 'fixture',
	commit: '0'.repeat(40),
	attribution: 'fixture',
	license: 'fixture',
}

export function createSpanishDictionarySeed({
	version = 1,
	entries = Object.values(dictionaryFixtureEntries),
}: {
	version?: number
	entries?: readonly SpanishDictionaryEntry[]
} = {}) {
	return {
		version,
		language: 'es',
		source: fixtureSource,
		entries,
	}
}

export function createItalianDictionarySeed({
	version = 1,
	entries = Object.values(italianDictionaryFixtureEntries),
}: {
	version?: number
	entries?: readonly ItalianDictionaryEntry[]
} = {}) {
	return {
		version,
		language: 'it',
		source: fixtureSource,
		entries,
	}
}
