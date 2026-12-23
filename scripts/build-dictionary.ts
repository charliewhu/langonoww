import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	WIKTIONARY_DICTIONARIES_SOURCE,
	convertWiktionaryDictionary,
	serializeDictionarySeed,
} from '../src/lib/adapters/dictionary/conversion.ts'

const MANIFEST_PATH = fileURLToPath(new URL('../src/lib/catalogue/manifest.json', import.meta.url))
const SEED_DIRECTORY = fileURLToPath(new URL('../static/dictionaries', import.meta.url))

interface ManifestLanguageEntry {
	code: string
	name: string
	seedVersion: number
}

interface LanguageManifest {
	defaultLanguage: string
	languages: ManifestLanguageEntry[]
}

function readArgument(name: string) {
	const values = process.argv
		.map((argument, index) => ({ argument, index }))
		.filter(({ argument }) => argument === `--${name}`)
		.map(({ index }) => process.argv[index + 1])
		.filter((value) => value !== undefined)
	return values.at(-1)
}

function printUsage() {
	console.error(
		'Usage: pnpm dictionary:build -- --language <code> --name <display name> --version <seed version> --source <file>',
	)
}

function readManifest() {
	if (!existsSync(MANIFEST_PATH)) return { defaultLanguage: '', languages: [] }
	const parsed = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as Partial<LanguageManifest>
	return {
		defaultLanguage: parsed.defaultLanguage ?? '',
		languages: Array.isArray(parsed.languages) ? parsed.languages : [],
	}
}

function updateManifest(manifest: LanguageManifest, entry: ManifestLanguageEntry) {
	const languages = [...manifest.languages]
	const index = languages.findIndex((language) => language.code === entry.code)
	if (index === -1) languages.push(entry)
	else languages[index] = entry

	const defaultLanguage = languages.some((language) => language.code === manifest.defaultLanguage)
		? manifest.defaultLanguage
		: entry.code

	return { defaultLanguage, languages }
}

function main() {
	const language = readArgument('language')?.trim()
	const name = readArgument('name')?.trim()
	const versionArgument = readArgument('version')?.trim()
	const source = readArgument('source')
	if (!language || !name || !versionArgument || !source) {
		printUsage()
		process.exitCode = 1
		return
	}
	if (!/^[a-z0-9-]+$/i.test(language)) {
		console.error(`Invalid Language code "${language}"`)
		process.exitCode = 1
		return
	}
	const version = Number(versionArgument)
	if (!Number.isInteger(version) || version < 1) {
		console.error(`Invalid seed version "${versionArgument}"`)
		process.exitCode = 1
		return
	}

	const inputPath = resolve(source)
	if (!existsSync(inputPath)) {
		console.error(`Source file not found: ${inputPath}`)
		process.exitCode = 1
		return
	}

	const seed = convertWiktionaryDictionary({
		tsv: readFileSync(inputPath, 'utf8'),
		language,
		version,
		source: WIKTIONARY_DICTIONARIES_SOURCE,
	})

	const outputPath = resolve(SEED_DIRECTORY, `${language}.seed`)
	mkdirSync(dirname(outputPath), { recursive: true })
	writeFileSync(outputPath, serializeDictionarySeed(seed))

	const manifest = updateManifest(readManifest(), { code: language, name, seedVersion: version })
	mkdirSync(dirname(MANIFEST_PATH), { recursive: true })
	writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, '\t')}\n`)

	const headwordCount = new Set(seed.entries.map((entry) => entry.headword)).size
	const formCount = seed.entries.reduce((total, entry) => total + entry.forms.length, 0)
	console.log(
		`Wrote ${outputPath}: ${headwordCount} headwords, ${seed.entries.length} entries, ${formCount} forms`,
	)
	console.log(`Updated ${MANIFEST_PATH}: ${language} (${name}) version ${version}`)
}

main()
