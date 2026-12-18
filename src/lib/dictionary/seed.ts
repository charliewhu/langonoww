import type { SpanishDictionarySeed } from './conversion'

export async function loadSpanishDictionarySeed() {
	const { default: seed } = await import('./spanish-en.seed.json')
	return seed as SpanishDictionarySeed
}
