import type { SpanishDictionaryEntry } from '#lib/dictionary/conversion'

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
		source: {
			repository: 'fixture',
			commit: '0'.repeat(40),
			attribution: 'fixture',
			license: 'fixture',
		},
		entries,
	}
}
