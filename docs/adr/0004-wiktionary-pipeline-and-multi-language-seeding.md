# Generic Wiktionary dictionary pipeline and multi-Language reading

_Status: accepted._

## Context

Langonoww could only read Spanish, and its Spanish Dictionary came from a bespoke frequency-pruned conversion of `doozan/spanish_data`. Adding Italian or any future Language meant writing another one-off pipeline, and the Reader had no way to switch between Languages, remember the last Language, or rely on complete dictionary coverage. The Reader also meets Italian elided Words such as `l'uomo` or `dell'acqua`, where tokenization keeps the apostrophe inside one Word and the full form may have no Dictionary entry. This decision extends [ADR-0001](./0001-language-aware-readers-and-dictionary.md) and [ADR-0002](./0002-separate-dictionary-store.md) and respects the layer boundaries in [ADR-0003](./0003-hexagonal-architecture.md).

## Decision

### Pinned source and full datasets

- Both Dictionaries come from [Vuizur/Wiktionary-Dictionaries](https://github.com/Vuizur/Wiktionary-Dictionaries) at commit `be0cfb8d614470bc8b9d9006ddff8b921cd5c2e3`, using the full Spanish–English and Italian–English TSV files. Nothing is fetched from upstream at runtime or build time.
- Upstream data is Wiktionary under CC BY-SA 3.0 and GFDL, extracted by Wiktextract/kaikki. `Vuizur/Wiktionary-Dictionaries` has no separate `LICENSE` file, so README terms and attribution are embedded in each seed's `source` metadata (repository, commit, attribution, license).
- Every dataset is imported in full with no lemma cap and no frequency filtering. Because the TSV has no frequency data, every entry stores `frequency: 0`. This keeps coverage complete and the pipeline simple; frequency-based ranking and pruning are dropped. Lookup ties fall back to headword then part-of-speech ordering.

### Generic Wiktionary TSV converter and seeds

- One converter (`src/lib/adapters/dictionary/conversion.ts`) accepts TSV text, Language code, seed version and source metadata, parses the `headword|form…` column and repeated `<i>pos</i><br><ol><li>gloss</li>…</ol>` blocks, strips HTML, lowercases/trims/deduplicates/sorts forms, merges duplicate headword and part-of-speech rows, deduplicates and sorts Translations, drops entries with no Translations, maps Wiktionary part-of-speech names to short app labels (`noun→n`, `verb→v`, `name→prop`, etc.) and keeps rare labels lowercase. Output is sorted by headword then part of speech and `JSON.stringify`ed deterministically, so rebuilding from the same pinned TSV produces no diff.
- The build script (`scripts/build-dictionary.ts`, `pnpm dictionary:build -- --language <code> --name <display name> --version <seed version> --source <file>`) is metadata-driven: it converts the source TSV, writes the seed asset by Language-code convention (`static/dictionaries/<code>.seed`) with pinned source metadata, and upserts the `{ code, name, seedVersion }` entry in the generated manifest (`src/lib/catalogue/manifest.json`). There are no per-Language TypeScript constants, build configuration registries or loader functions; adding a future Language is build/data work rather than TS edits.
- Spanish and Italian have separate checked-in artifacts (`es.seed`, `it.seed`) and manifest-declared seed versions (`3` for Spanish, above the legacy `2`, so existing Spanish stores reseed; `1` for Italian). The old doozan converter, script, seed and documentation are removed.

### Lazy per-Language dictionary loading and defaults

- The manifest catalogue (`src/lib/catalogue/languages.ts`) supplies supported Languages, default Language and lookup by code everywhere (routes and composition); it validates unique codes, a listed default Language and positive seed versions at load. Currently Spanish (`es`, default) and Italian (`it`) are declared. The reading store no longer seeds Users, Languages or Readers at boot; Reader ensure/save writes the needed `users` and `languages` rows lazily, and existing Readers, Texts, Words, statuses, Seen counts and completions remain isolated per Language and untouched.
- Each Language's Dictionary lives in its own IndexedDB database (`langonoww-dictionary-<code>`) and is opened only on demand for that Language. Bootstrap awaits only the reading store so the shell renders without waiting for any Dictionary database, seed fetch or parse; the AppShell effect triggers loading the current route's Language in the background, and switching Language triggers the target Language only. Other supported Languages stay idle until visited.
- The generic loader (`src/lib/adapters/dictionary/seed.ts`) addresses assets only by Language code (`/dictionaries/<code>.seed`) from the manifest entry. Loading a Language checks its stored `dictionaries` row against the manifest seed version, fetches via `fetch` + `response.json()` only a missing or stale raw JSON seed asset under `static/dictionaries/` (never JS JSON module imports, whose Vite transform emits huge array literals that overflow the iOS Safari parser stack), validates the fetched seed's language and version against the manifest entry, replaces only that Language's seed-owned `dictionary_entries` rows plus its version row in a transaction, and saves that Language's Dictionary store once if it seeded. Up-to-date Language loads neither fetch the seed nor trigger a save.
- The Dictionary repository exposes per-Language `idle`/`loading`/`ready`/`error` status and change subscriptions without putting Svelte in services. Text tooltips subscribe through the app, show `Loading translations...` while pending and `Translations unavailable` on failure, then update to Translations or `No translation` when the Language Dictionary becomes ready. Failed loads stay recorded on that Language instead of rejecting the non-blocking app shell.

### Apostrophe lookup fallback

- `Dictionary.lookup` first performs the existing exact lowercase lookup over headwords and forms. Only if that finds no entries and the Word contains a straight (`'`) or curly (`’`) apostrophe does it retry with the lowercased suffix after the last apostrophe. Exact matches with apostrophes still take precedence.
- Tokenization and Word identity are unchanged: elided Words are not split, so unfamiliar counts and stored Words stay consistent. A Word with neither exact nor fallback match still yields no Translations and the existing no-translation tooltip state.

### Language preference, dropdown and routing

- One client-only helper (`src/routes/languagePreference.ts`) stores the selected Language code under local storage key `langonoww.language`, validates it against supported Languages and falls back to Spanish when missing, unsupported or storage is unavailable.
- `/[lang]` remains the Language-scoped route. Valid Language loads persist the preference; direct valid URLs win over the stored preference. `/` and legacy language-less paths (`/texts`, `/texts/add`, Text detail, completed Text, `/words`) redirect to the remembered valid Language with a `307`, and unsupported route codes still return not found.
- The navbar Language dropdown shows the current Language and links to each supported Language. Cross-Language links preserve `/texts`, `/texts/add` and `/words`; Text detail and completed Text routes land on the target Language's Texts list; selecting the current Language keeps the current place. Selecting a Language stores the preference before navigating.

## Trade-offs

- Full unpruned datasets add roughly 56 MB of checked-in JSON and ~225k Dictionary rows across both Languages. Each Language's first load downloads, parses and writes its own dataset once per install or seed-version change; later loads read only the visited Language's store and the shell is no longer blocked by Dictionary loading. This cost is accepted to gain complete coverage, offline availability after a Language loads and no frequency pipeline.
- With `frequency: 0`, ambiguous forms no longer rank by real-world frequency; ordering is deterministic by headword and part of speech.
- Lazy per-Language loading means an unvisited Language is not yet available offline until it has been opened once, and tooltips can briefly show a loading state on first read.
- The apostrophe suffix fallback is a small heuristic that covers common elisions without changing tokenization or Word identity; it can translate a trailing suffix of an unrelated apostrophe-containing form, accepted because exact matches always win and the result is still a Dictionary translation.
- The generic converter necessarily changes some Spanish Translations, forms and labels compared with the old doozan source, so tests and expectations follow the Wiktionary data.

## Compatibility

- ADR-0001: still language-aware Readers with seeded Wiktionary Dictionaries and a generic TSV converter; now pitched as the full multi-Language pipeline.
- ADR-0002: still separate Dictionary stores with manual `load()`/`save()`, no Dictionary writes on Reader commits and no seed fetch for up-to-date Languages; each Language now has its own `langonoww-dictionary-<code>` database loaded lazily in the background, with the seed check/fetch/save cycle running per visited Language once.
- ADR-0003: Wiktionary conversion, pinned source metadata and the generic seed loader live in the dictionary adapter group (`src/lib/adapters/dictionary/conversion.ts`, `seed.ts`); per-Language store loading shares that group (`src/lib/adapters/dictionary/schema.ts`, `dictionaryRepository.ts`, `lazyDictionaryRepository.ts`) wired by app composition; the dictionary service exposes status/subscription over the port without Svelte imports; the generated manifest and shared Language catalogue live in `src/lib/catalogue/` and are importable by routes and composition; Language preference and dropdown live in routes and consume injected services.
- Amendments (manifest slice): seed versions moved from TypeScript constants/per-Language config to the generated manifest, seed artifact names changed from `spanish-en.seed`/`italian-en.seed` to `<code>.seed` (`es.seed`/`it.seed`), and bootstrap no longer receives the Language list from the root layout. All earlier lazy-loading, per-Language store isolation and conversion rules remain in force.
- Amendments (library tidy slice, #141): the separate dictionary support layer was folded into the dictionary adapters; the session helper resolves the current User before bootstrap with no default User and no boot-time seeding of Users, Languages or Readers; services are constructed for the current User, addressed by Language and ensure Readers lazily through idempotent `ensureReader`; the concrete Unit of Work lives in `src/lib/adapters/unitOfWork.ts` directly over the reading connection, and each store adapter owns its IndexedDB persister with an explicit awaited save and no auto-persisting; test files moved to sibling `__tests__/` directories. Earlier conversion, manifest, lazy-loading and per-Language isolation decisions remain in force.
