import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { dictionaryBuildConfigs } from '../src/lib/dictionary/config.ts'
import {
	convertWiktionaryDictionary,
	serializeDictionarySeed,
} from '../src/lib/dictionary/conversion.ts'

function readArgument(name: string) {
	const values = process.argv
		.map((argument, index) => ({ argument, index }))
		.filter(({ argument }) => argument === `--${name}`)
		.map(({ index }) => process.argv[index + 1])
		.filter((value) => value !== undefined)
	return values.at(-1)
}

function resolveInputFile(
	config: (typeof dictionaryBuildConfigs)[keyof typeof dictionaryBuildConfigs],
) {
	const source = readArgument('source')
	if (source) return resolve(source)

	const sourceDir = readArgument('source-dir')
	if (!sourceDir) return undefined

	const candidates = [config.inputFile, ...(config.alternateInputFiles ?? [])].map((file) =>
		resolve(sourceDir, file),
	)
	return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]
}

function main() {
	const requestedLanguage = readArgument('language') ?? 'es'
	const config = dictionaryBuildConfigs[requestedLanguage as keyof typeof dictionaryBuildConfigs]
	if (!config) {
		console.error(
			`Unknown dictionary language "${requestedLanguage}". Supported: ${Object.keys(dictionaryBuildConfigs).join(', ')}`,
		)
		process.exitCode = 1
		return
	}

	const inputPath = resolveInputFile(config)
	if (!inputPath) {
		console.error(
			'Usage: node scripts/build-dictionary.ts --language <code> (--source <file> | --source-dir <dir>) [--out <path>]',
		)
		console.error(
			`Expected source directory to contain ${config.inputFile} (pinned commit ${config.source.commit})`,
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

	const outputPath = resolve(readArgument('out') ?? config.outputFile)
	mkdirSync(dirname(outputPath), { recursive: true })
	writeFileSync(outputPath, serializeDictionarySeed(seed))

	const headwordCount = new Set(seed.entries.map((entry) => entry.headword)).size
	const formCount = seed.entries.reduce((total, entry) => total + entry.forms.length, 0)
	console.log(
		`Wrote ${outputPath}: ${headwordCount} headwords, ${seed.entries.length} entries, ${formCount} forms`,
	)
}

main()
