# Separate Dictionary store and lazy per-Language dictionary seeding

_Status: accepted; per-Language lazy loading is extended by [ADR-0004](./0004-wiktionary-pipeline-and-multi-language-seeding.md)._

Supersedes the dictionary-persistence portion of [ADR-0001](./0001-language-aware-readers-and-dictionary.md).

## Context

Each Language's Dictionary is a large, seed-owned, read-only-at-runtime dataset, while a Reader's Texts, Words and completion state are small and mutated on every Word click. Persisting both in the `langonoww` TinyBase store meant every Reader commit rewrote the multi-megabyte Dictionary, and boot had to load seed artifacts even when the persisted Dictionary was already current. TinyBase stores one table per key in a single IndexedDB database, so separating the data requires a separate store and database rather than another table in `langonoww`.

## Decision

- Dictionary tables (`dictionaries`, `dictionary_entries`) live in their own TinyBase store persisted per Language to IndexedDB database `langonoww-dictionary-<languageCode>` (for example `langonoww-dictionary-es`, `langonoww-dictionary-it`). The reading store keeps reading tables plus the persisted `languages` table in `langonoww`. The legacy shared `langonoww-dictionary` database is no longer opened.
- The reading store schema contains only reading tables, including the persisted `languages` table. Reading boot loads it with its reading schema, seeds no Users, Languages or Readers, and saves only reading tables through one explicit manual save awaited after a successful Reader commit (no auto-persisting). Shell render awaits only the reading store.
- Each Language's Dictionary store uses manual `load()`/`save()` rather than auto-persisting and loads lazily in the background after the shell is available, only when that Language is displayed/requested. Its seed check compares the stored `dictionaries` row version against the Language's manifest `seedVersion` and calls `fetch` + `response.json()` for the checked-in raw JSON seed asset addressed by Language code (`static/dictionaries/<code>.seed`) only when missing or stale. It seeds only when needed and saves once only after seeding; up-to-date Language loads neither rewrite the Dictionary nor trigger writes. Reader commits persist through the reading store only. A seed-version change replaces only that Language's seed-owned dictionary rows and refreshes its repository cache while leaving other Languages and reading data untouched.
- Repositories own their stores directly: the reading repository reads from reactive reading tables and writes to the reading store, while the lazy dictionary repository loads per-Language stores on demand, caches the reconstituted Dictionary, exposes status/subscription for UI loading states, and invokes the store loader only for the requested Language. Each store adapter owns its IndexedDB persister concretely: the reading connection owns its explicit save and passes it internally to the adapter Unit of Work, and the dictionary adapter uses manual load/save only after seeding. The composition root wires the reading connection, stores, repositories, adapter Unit of Work and services together without threading persist callbacks.

Implementation constraints and gotchas: [docs/tinybase.md](../tinybase.md).

## Trade-offs

- Per-Language databases add an open/version check per visited Language, but a refresh only loads and hydrates the Language currently displayed instead of every supported Dictionary. The reading shell renders first and Dictionary loading continues in the background.
- Manual Dictionary persistence means dictionary changes must go through an explicit save after reseeding; this is intentional because the Dictionary is seed-owned and otherwise immutable at runtime, and it avoids rewriting the whole Dictionary whenever a Language is reopened or loaded.
- A returning Reader on an unvisited Language or after a seed-version change still waits for that Language's Dictionary store to load before tooltips resolve; the UI shows a loading translation state meanwhile rather than blocking the whole page.
