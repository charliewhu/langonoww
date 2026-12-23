import type * as conversion from '#lib/adapters/dictionary/conversion'

export const DICTIONARY_SEED_DIRECTORY = '/dictionaries'

export function dictionarySeedPath(languageCode: string, version?: number) {
	const path = `${DICTIONARY_SEED_DIRECTORY}/${languageCode}.seed`
	return version === undefined ? path : `${path}?v=${version}`
}

export async function loadDictionarySeed(languageCode: string, version?: number) {
	const url = dictionarySeedPath(languageCode, version)
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to load dictionary seed ${url}: ${response.status}`)
	}
	return (await response.json()) as conversion.DictionarySeed
}
