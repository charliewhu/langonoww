import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
	dictionaryConfigs,
	findDictionaryConfig,
	type DictionaryConfig,
} from '../src/lib/adapters/dictionary/config.ts'
import {
	convertWiktionaryDictionary,
	serializeDictionarySeed,
} from '../src/lib/adapters/dictionary/conversion.ts'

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
		`Usage: pnpm dictionary:build -- --language <${Object.keys(dictionaryConfigs).join('|')}> (--source <file> | --source-dir <dir>)`,
	)
}

function resolveInputPath(config: DictionaryConfig) {
	const source = readArgument('source')
	if (source) return resolve(source)

	const sourceDir = readArgument('source-dir')
	if (!sourceDir) return undefined
	return resolve(sourceDir, config.inputFile)
}

function main() {
	const requestedLanguage = readArgument('language')
	if (!requestedLanguage) {
		printUsage()
		process.exitCode = 1
		return
	}

	const config = findDictionaryConfig(requestedLanguage)
	if (!config) {
		console.error(
			`Unknown dictionary language "${requestedLanguage}". Supported: ${Object.keys(dictionaryConfigs).join(', ')}`,
		)
		printUsage()
		process.exitCode = 1
		return
	}

	const inputPath = resolveInputPath(config)
	if (!inputPath) {
		printUsage()
		process.exitCode = 1
		return
	}
	if (!existsSync(inputPath)) {
		console.error(
			`Source file not found: ${inputPath}. Expected ${config.inputFile} at pinned commit ${config.source.commit}.`,
		)
		process.exitCode = 1
		return
	}

	const seed = convertWiktionaryDictionary({
		tsv: readFileSync(inputPath, 'utf8'),
		language: config.language,
		version: config.version,
		source: config.source,
	})

	const outputPath = resolve(config.outputFile)
	mkdirSync(dirname(outputPath), { recursive: true })
	writeFileSync(outputPath, serializeDictionarySeed(seed))

	const headwordCount = new Set(seed.entries.map((entry) => entry.headword)).size
	const formCount = seed.entries.reduce((total, entry) => total + entry.forms.length, 0)
	console.log(
		`Wrote ${outputPath}: ${headwordCount} headwords, ${seed.entries.length} entries, ${formCount} forms`,
	)
}

main()
