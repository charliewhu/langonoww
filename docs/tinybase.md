# TinyBase conventions and gotchas

Non-obvious constraints of the TinyBase adapters. See [ADR-0002](./adr/0002-separate-dictionary-store.md) for the storage split decision.

## Reactive reading tables

- `createReactiveReadingTables` (`src/lib/adapters/tinybase.ts`) builds per-table reactive getters with Svelte's `createSubscriber` and a TinyBase `addTableListener`. Each getter subscribes on read and unsubscribes when the Svelte effect re-runs or is disposed.
- Create these getters as part of composition setup before services are exposed to Svelte: `bootstrap` creates them after `openPersistedStore` resolves, and `TestRuntime` creates them during initialization inside `untrack`. Do not create them on demand in arbitrary async code. `TinybaseRepository` accepts the resulting `readTables` callback so reads from reactive Svelte contexts track TinyBase changes; defaulting to `store.getTables()` is non-reactive and for tests only.
- Only reading tables are exposed reactively; the Dictionary store is read through its repository cache, not Svelte reactivity.

## Store and repository ownership

- Repositories own their stores directly. `TinybaseRepository` reads from reactive reading tables and writes to the reading store; `TinybaseDictionaryRepository` reads and caches from the Dictionary store.
- Do not pass stores callers or introduce a shared store singleton. The composition root (`bootstrap`) opens both stores and wires repositories, Unit of Work, and services.
- The Unit of Work (`src/lib/adapters/uow.ts`) supplies the reading-store transaction boundary and the persist callback. Services never touch TinyBase directly.

## Reading vs Dictionary persistence and seed versions

- Both stores are separate IndexedDB databases (`langonoww` and `langonoww-dictionary`), because TinyBase persists one table per key in one database.
- Reading store: loads with the reading schema, seeds missing app defaults (`users`, `languages`, `readers`), and saves only when defaults actually changed. Reader commits persist through the reading store's `persist()` only.
- Dictionary store: manual `load()`/`save()`; no auto-persisting. Boot loads it once, compares the stored `dictionaries` row version against the static seed version constant, dynamically imports and seeds only when missing or version differs, then saves once. Up-to-date boots must not call `save()` or download the seed payload.
- A seed-version change replaces only seed-owned dictionary rows for that language, leaves reading data untouched, and must bump `SPANISH_DICTIONARY_SEED_VERSION` in `src/lib/dictionary/conversion.ts`.
- Never persist the Dictionary from a Reader commit path; doing so rewrites a multi-megabyte dataset on every Word click.

## IndexedDB connection and transaction completion

- With manual `save()`, wait for the returned promise before assuming data is durable; TinyBase completes the IndexedDB transaction asynchronously.
- In tests and setup helpers, close the connection and resolve only from `transaction.oncomplete` (never right after issuing requests). Resolving early races with `deleteDatabase`, which fires `onblocked` if a connection with pending work is still open.
- After `deleteDatabase`, wait for `onsuccess`; reject on `onerror` and `onblocked` so leaked connections surface as failures instead of hanging teardown.
- `readRawTables` in `src/lib/test-utils/indexedDb.ts` is the reusable pattern: collect results in `onsuccess`, then `db.close()` and resolve in `transaction.oncomplete`; reject and close on `transaction.onerror`/`onabort`.
