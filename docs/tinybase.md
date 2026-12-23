# TinyBase conventions and gotchas

Non-obvious constraints of the TinyBase adapters. See [ADR-0002](./adr/0002-separate-dictionary-store.md) for the storage split decision and [ADR-0004](./adr/0004-wiktionary-pipeline-and-multi-language-seeding.md) for the multi-Language seeding and preference decisions.

## Reactive reading tables

- `createReactiveReadingTables` (`src/lib/adapters/reading/reactiveTables.ts`) builds per-table reactive getters with Svelte's `createSubscriber` and a TinyBase `addTableListener`. Each getter subscribes on read and unsubscribes when the Svelte effect re-runs or is disposed.
- Create these getters as part of composition setup before services are exposed to Svelte: `bootstrap` creates them after `openReadingStore` resolves, and `TestRuntime` creates them during initialization inside `untrack`. Do not create them on demand in arbitrary async code. `createReaderRepository` in `src/lib/adapters/reading/readerRepository.ts` accepts the resulting `readTables` callback so reads from reactive Svelte contexts track TinyBase changes; defaulting to `store.getTables()` is non-reactive and for tests only.
- Only reading tables are exposed reactively; the Dictionary store is read through its repository cache, not Svelte reactivity.

## Store and repository ownership

- Repositories own their stores directly. `createReaderRepository` reads from reactive reading tables and writes to the reading store; `createDictionaryRepository` reads and caches from the Dictionary store.
- Do not pass stores callers or introduce a shared store singleton. The composition root (`bootstrap`) opens both stores and wires repositories, Unit of Work, and services.
- The Unit of Work's transaction capability lives in `src/lib/services/unitOfWork.ts`; `createTinybaseTransaction` (`src/lib/adapters/store/tinybaseTransaction.ts`) supplies the reading-store transaction boundary and `reading/schema.ts` supplies the persist callback. Services never touch TinyBase directly.

## Reading store boot and idempotent Reader seeding

- Reading store (`langonoww`): loads with the reading schema and does not seed Users, Languages or Readers at boot (`openReadingStore` only loads existing data and performs no save). Existing Readers, Texts, Words, statuses, Seen counts and completions remain untouched and readable. The Reader repository writes the needed `users` and `languages` rows whenever a Reader is saved, including through the Reader service's idempotent `ensureReader(language)`, which creates and saves a missing Reader for the current User and Language only and never overwrites existing reading data. `AppShell.svelte` triggers `ensureReader` when a Language mounts.
- The session helper (`src/lib/app/session.ts`) resolves the current User before bootstrap: it reads `localStorage` key `langonoww.user`; when absent it adopts legacy User `'1'` only when existing local reading data (`readers`, `texts`, `text_words` or `words`) is present in the reading store, otherwise it generates and persists a UUID. The root layout passes the resolved User to `bootstrap` (`src/lib/app/bootstrap.ts`).
- Supported Languages and the default Language come from the generated manifest `src/lib/catalogue/manifest.json` through `src/lib/catalogue/languages.ts`; the Languages list is not passed from routes. Reader Language rows are written lazily when a Reader is ensured/saved, and each Language's seed is loaded by code from `static/dictionaries/<code>.seed`.

## Reading vs Dictionary persistence and per-Language seed versions

- Both stores use separate IndexedDB databases: the reading store `langonoww`, and one Dictionary store per Language `langonoww-dictionary-<languageCode>` (for example `langonoww-dictionary-es`, `langonoww-dictionary-it`), because TinyBase persists one table per key in one database and loading every Language's tables on each refresh is slow. The legacy shared `langonoww-dictionary` database is no longer opened.
- Reading store: loads with the reading schema and does not seed or save on boot. Reader commits persist through the reading store's `persist()` only, writing `users`, `languages` and Reader rows as needed.
- Dictionary store (one per Language): manual `load()`/`save()`; no auto-persisting. The manifest catalogue entry supplies each Language's code and expected seed version, and the generic loader `src/lib/adapters/dictionary/seed.ts` fetches `/dictionaries/<code>.seed` with `fetch` + `response.json()` only when that Language's stored `dictionaries` row is missing or its version differs. Before seeding, `assertDictionarySeedMatches` rejects a fetched seed whose `language` or `version` does not match the manifest entry. Do not import seed JSON as JS modules: Vite's large JSON module transform overflows the iOS Safari parser stack.
- Bootstrap awaits only the reading store; it does not open any Dictionary database. `createLazyDictionaryRepository` (`src/lib/adapters/dictionary/lazyDictionaryRepository.ts`) exposes `idle`/`loading`/`ready`/`error` status and subscriptions, opens only the requested Language's `langonoww-dictionary-<code>` database in the background, and AppShell calls `ensureLoaded(currentLanguage)` so refreshes load only the current Language. On stale or missing Language it fetches that seed and calls `seedDictionary` (`src/lib/adapters/dictionary/schema.ts`), which replaces only `dictionary_entries` rows where `dictionary === seed.language`, writes that Language's `dictionaries` row version, and leaves other data untouched in a single store transaction; `save()` runs once only if that Language seeded. Up-to-date Language loads must not fetch the seed, rewrite tables, or call `save()`.
- Text tooltips subscribe to dictionary changes, show a loading message until the Language Dictionary is ready and an unavailable message on failure, then show Translations or the existing no-translation state. Reader commits still never persist the Dictionary.
- A seed-version change for one Language replaces only that Language's seed-owned dictionary rows, refreshes repository caches through table listeners, leaves reading data untouched, and requires updating that Language's `seedVersion` in `src/lib/catalogue/manifest.json` (the `dictionary:build` command does this alongside the seed asset).
- Never persist the Dictionary from a Reader commit path; doing so rewrites a multi-megabyte dataset on every Word click.

## IndexedDB connection and transaction completion

- With manual `save()`, wait for the returned promise before assuming data is durable; TinyBase completes the IndexedDB transaction asynchronously.
- In tests and setup helpers, close the connection and resolve only from `transaction.oncomplete` (never right after issuing requests). Resolving early races with `deleteDatabase`, which fires `onblocked` if a connection with pending work is still open.
- After `deleteDatabase`, wait for `onsuccess`; reject on `onerror` and `onblocked` so leaked connections surface as failures instead of hanging teardown.
- `readRawTables` in `src/lib/test-utils/indexedDb.ts` is the reusable pattern: collect results in `onsuccess`, then `db.close()` and resolve in `transaction.oncomplete`; reject and close on `transaction.onerror`/`onabort`.
