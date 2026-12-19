import type { SpanishDictionarySeed } from '#lib/dictionary/conversion'

export async function loadSpanishDictionarySeed() {
	const { default: seed } = await import('#lib/dictionary/spanish-en.seed.json')
	return seed as SpanishDictionarySeed
}
