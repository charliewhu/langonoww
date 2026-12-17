# Spanish → English Dictionary seed

The bundled dictionary is generated from [doozan/spanish_data](https://github.com/doozan/spanish_data) at the pinned commit `d23e4048b98f58fa75da92aa44295af418c31cd6`. The app imports the checked-in `src/lib/dictionary/spanish-en.seed.json` artifact directly; neither the app nor the build fetches upstream data at runtime or build time.

## Contents

- The top 10,000 Spanish lemmas by frequency from `frequency.csv`, joined with Wiktionary-derived glosses and parts of speech from `es-en.data`.
- Inflected forms from `es_allforms.csv` joined to their lemma entries, limited to forms that appear in the `frequency.csv` usage data to keep the seed compact.
- A seed `version` and source attribution/license metadata embedded in the artifact.

## Attribution and licenses

Source data: <https://github.com/doozan/spanish_data>.

- `es-en.data` and `es_allforms.csv` are derived from [Wiktionary](https://en.wiktionary.org) (CC BY-SA).
- `frequency.csv` is from [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by hermitdave (CC BY-SA 3.0).
- The `doozan/spanish_data` repository is distributed under CC BY 4.0; see its `LICENSE` file.
- Compiled data credit: doozan/spanish_data (CC BY 4.0).

## Reproducing the artifact

```sh
mkdir -p .spanish-data
for file in frequency.csv es-en.data es_allforms.csv LICENSE; do
  curl -fL -o ".spanish-data/$file" \
    "https://raw.githubusercontent.com/doozan/spanish_data/d23e4048b98f58fa75da92aa44295af418c31cd6/$file"
done
pnpm dictionary:build -- --source-dir .spanish-data
```

The script writes the sorted, compact JSON seed to `src/lib/dictionary/spanish-en.seed.json`. Re-running it against the same pinned sources is deterministic. Bump `SPANISH_DICTIONARY_SEED_VERSION` in `src/lib/dictionary/conversion.ts` when the generated seed contents change so existing TinyBase stores reconcile their seed-owned dictionary rows on next open without touching User, Reader, Text, or Word data.
