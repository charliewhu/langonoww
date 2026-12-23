import type * as conversion from '#lib/adapters/dictionary/conversion'

export const DICTIONARY_SEED_DIRECTORY = '/dictionaries'

export function dictionarySeedPath(languageCode: string) {
	return `${DICTIONARY_SEED_DIRECTORY}/${languageCode}.seed`
}

export async function loadDictionarySeed(languageCode: string) {
	const url = dictionarySeedPath(languageCode)
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to load dictionary seed ${url}: ${response.status}`)
	}
	return (await response.json()) as conversion.DictionarySeed
}
