import * as domain from '#lib/domain'
import rawManifest from '#lib/catalogue/manifest.json'

export interface LanguageManifestEntry {
	readonly code: string
	readonly name: string
	readonly seedVersion: number
}

export interface LanguageManifest {
	readonly defaultLanguage: string
	readonly languages: readonly LanguageManifestEntry[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null
}

export function validateLanguageManifest(value: unknown) {
	if (!isRecord(value)) throw new Error('Language manifest must be an object')

	const defaultLanguage = value.defaultLanguage
	if (typeof defaultLanguage !== 'string' || defaultLanguage.length === 0) {
		throw new Error('Language manifest must declare a default Language')
	}

	if (!Array.isArray(value.languages) || value.languages.length === 0) {
		throw new Error('Language manifest must list at least one Language')
	}

	const entries: LanguageManifestEntry[] = []
	const seenCodes = new Set<string>()
	for (const rawEntry of value.languages) {
		if (!isRecord(rawEntry)) throw new Error('Language manifest entry must be an object')

		const { code, name, seedVersion } = rawEntry
		if (typeof code !== 'string' || code.length === 0) {
			throw new Error('Language manifest entry must declare a code')
		}
		if (typeof name !== 'string' || name.length === 0) {
			throw new Error(`Language manifest entry ${code} must declare a name`)
		}
		if (typeof seedVersion !== 'number' || !Number.isInteger(seedVersion) || seedVersion < 1) {
			throw new Error(`Language manifest entry ${code} must declare a positive seed version`)
		}
		if (seenCodes.has(code)) {
			throw new Error(`Language manifest has duplicate Language code: ${code}`)
		}
		seenCodes.add(code)
		entries.push({ code, name, seedVersion })
	}

	if (!seenCodes.has(defaultLanguage)) {
		throw new Error(`Language manifest default Language is not listed: ${defaultLanguage}`)
	}

	return { defaultLanguage, languages: entries }
}

export const languageManifest = validateLanguageManifest(rawManifest)

const languageList = languageManifest.languages.map(
	(entry) => new domain.Language({ code: entry.code, name: entry.name }),
)

export const DEFAULT_LANGUAGE_CODE = languageManifest.defaultLanguage
export const DEFAULT_LANGUAGE = languageList.find(
	(language) => language.code === DEFAULT_LANGUAGE_CODE,
)!

export function supportedLanguages() {
	return [...languageList]
}

export function supportedLanguageEntries() {
	return [...languageManifest.languages]
}

export function findLanguage(code: string | undefined) {
	return languageList.find((language) => language.code === code)
}

export function findLanguageEntry(code: string | undefined) {
	return languageManifest.languages.find((entry) => entry.code === code)
}
