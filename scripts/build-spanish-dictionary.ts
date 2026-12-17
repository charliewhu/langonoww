import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
	convertSpanishDictionary,
	serializeSpanishDictionarySeed,
	SPANISH_DICTIONARY_LEMMA_LIMIT,
	SPANISH_DICTIONARY_SEED_VERSION,
	type SpanishDictionarySource,
} from '../src/lib/dictionary/conversion.ts'

// Pinned upstream revision of https://github.com/doozan/spanish_data.
export const SPANISH_DICTIONARY_SOURCE: SpanishDictionarySource = {
	repository: 'https://github.com/doozan/spanish_data',
	commit: 'd23e4048b98f58fa75da92aa44295af418c31cd6',
	attribution:
		'Derived from Wiktionary (CC BY-SA), FrequencyWords by hermitdave (CC BY-SA 3.0), and doozan/spanish_data (CC BY 4.0); https://github.com/doozan/spanish_data',
	license:
		'CC BY-SA 4.0 (Wiktionary-derived es-en.data and es_allforms.csv), CC BY-SA 3.0 (frequency.csv), CC BY 4.0 (doozan/spanish_data)',
}

function readArgument(name: string) {
	const index = process.argv.indexOf(`--${name}`)
	if (index === -1) return undefined
	return process.argv[index + 1]
}

function main() {
	const sourceDir = readArgument('source-dir')
	if (!sourceDir) {
		console.error(
			'Usage: node scripts/build-spanish-dictionary.ts --source-dir <dir> [--out <path>]',
		)
		console.error(
			'Expected source files at the pinned commit: frequency.csv, es-en.data, es_allforms.csv',
		)
		process.exitCode = 1
		return
	}

	const out = readArgument('out') ?? 'src/lib/dictionary/spanish-en.seed.json'
	const seed = convertSpanishDictionary({
		frequencyCsv: readFileSync(resolve(sourceDir, 'frequency.csv'), 'utf8'),
		esEnData: readFileSync(resolve(sourceDir, 'es-en.data'), 'utf8'),
		allFormsCsv: readFileSync(resolve(sourceDir, 'es_allforms.csv'), 'utf8'),
		source: SPANISH_DICTIONARY_SOURCE,
		version: SPANISH_DICTIONARY_SEED_VERSION,
		lemmaLimit: SPANISH_DICTIONARY_LEMMA_LIMIT,
	})

	const outputPath = resolve(out)
	mkdirSync(dirname(outputPath), { recursive: true })
	writeFileSync(outputPath, serializeSpanishDictionarySeed(seed))

	const lemmaCount = new Set(seed.entries.map((entry) => entry.headword)).size
	const formCount = seed.entries.reduce((total, entry) => total + entry.forms.length, 0)
	console.log(
		`Wrote ${outputPath}: ${lemmaCount} lemmas, ${seed.entries.length} entries, ${formCount} forms`,
	)
}

main()
