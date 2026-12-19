# Spanish → English Dictionary seed

The bundled Spanish Dictionary is generated from the full [Vuizur/Wiktionary-Dictionaries](https://github.com/Vuizur/Wiktionary-Dictionaries) Spanish–English TSV at the pinned commit `be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3`. The app fetches the checked-in `static/dictionaries/spanish-en.seed` JSON asset at runtime; neither the app nor the build fetches upstream data at runtime or build time.

Seeds are served as raw JSON assets and loaded with `fetch` + `response.json()` rather than imported as JSON modules, because Vite's dev transform turns large JSON imports into huge JS array literals that overflow the smaller iOS Safari parser stack (`Maximum call stack size exceeded`).

## Contents

- Every headword/part-of-speech row from the full `Spanish-English Wiktionary dictionary.tsv` (no frequency filtering or lemma cap).
- Translations parsed from the repeated `<i>part of speech</i><br><ol><li>gloss</li>…</ol>` blocks, with HTML stripped, empty glosses ignored, and duplicate headword+part-of-speech rows merged with deduplicated translations and forms.
- Headwords and inflected forms lowercased, trimmed, deduplicated and sorted.
- Wiktionary part-of-speech names mapped to the app's short labels (`noun→n`, `verb→v`, `name→prop`, `intj→interj`, `article→art`, `particle→part`, and so on); rare labels stay lowercase.
- `frequency` set to `0` for every entry because the source has no frequency data.
- Seed `version` (Spanish `3`) and pinned source metadata embedded in the artifact.

## Attribution and licenses

Source data: <https://github.com/Vuizur/Wiktionary-Dictionaries> at `be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3`.

- Wiktionary data is licensed CC BY-SA 3.0 and GFDL.
- The TSV files were extracted with [Wiktextract](https://github.com/tatuylonen/wiktextract) / [kaikki.org](https://kaikki.org).
- `Vuizur/Wiktionary-Dictionaries` has no separate `LICENSE` file; its README terms are recorded in the seed source metadata alongside the attribution above.

## Reproducing the artifact

Download the pinned TSV (for example to `.wiktionary-data/Spanish.tsv`; the local `.tsv` fixture name and the upstream filename `Spanish-English Wiktionary dictionary.tsv` are both accepted by the build script):

```sh
mkdir -p .wiktionary-data
curl -fL -o .wiktionary-data/Spanish.tsv \
  "https://raw.githubusercontent.com/Vuizur/Wiktionary-Dictionaries/be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3/Spanish-English%20Wiktionary%20dictionary.tsv"
pnpm dictionary:build -- --language es --source .wiktionary-data/Spanish.tsv
```

`pnpm dictionary:build` reads the per-Language build configuration in `src/lib/dictionary/config.ts` (input file, output artifact, source metadata and seed version) and writes compact, sorted, deterministic JSON. Re-running it against the same pinned source produces no diff. Bump `SPANISH_DICTIONARY_SEED_VERSION` in `src/lib/dictionary/conversion.ts` when the generated seed contents change so existing TinyBase stores reconcile their seed-owned dictionary rows on next open without touching User, Reader, Text, or Word data.
