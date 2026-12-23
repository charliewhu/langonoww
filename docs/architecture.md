# Architecture: folder map and request flows

Hexagonal layers are defined in [ADR-0003](./adr/0003-hexagonal-architecture.md). This document is the onboarding map: where code lives, and what happens on one read and one write.

## Folder map

```
src/
  routes/                         # SvelteKit UI and route-owned app configuration
    +layout.svelte                # composition entry point: passes User to bootstrap
    AppShell.svelte               # shell UI, Language dropdown, menu
    languageScope.ts              # route Language code -> Language + Language code
    languageNavigation.ts         # preserve section when switching Languages
    languagePreference.ts         # localStorage Language preference
    redirect.ts                   # remembered-Language redirects
    [lang]/...                    # pages, layouts and page specs
  lib/
    catalogue/
      manifest.json               # generated default Language and Language metadata/seed versions
      languages.ts                # manifest validation, supported/default Language and lookup
    domain/                       # business rules only; no framework or storage imports
      reader.ts                   # User, Reader, Text, TextWord, Word, tokenize, WordStatus,
                                  # readerIdFor, compareText
      dictionary.ts               # Dictionary, DictionaryEntry, Language, Translation
      validation.ts               # shared domain assertions
      index.ts                    # domain public surface
    services/                     # application use cases; framework-free
      ports.ts                    # IUnitOfWork, IReaderRepository, IDictionaryRepository, ISyncStatus/SyncStatus, status types
      container.ts                # createServices({ user, uow, dictionaries }) + Services type
      reader.ts                   # Reader queries and idempotent ensureReader
      text.ts                     # Text queries/commands, defensive Reader ensure + unfamiliar stats & completion summary
      word.ts                     # Word queries/status commands
      dictionary.ts               # Dictionary lookups, lazy load status + subscription
      sync.ts                     # framework-free sync status service over ISyncStatus (getStatus/subscribe)
      errors.ts                   # NotFoundError
      index.ts                    # services public surface
    adapters/                     # framework/storage implementations of service ports
      unitOfWork.ts               # concrete TinyBase Unit of Work over the reading connection
      store/
        parseStringArray.ts       # persisted JSON string-array parsing
      reading/
        schema.ts                 # mergeable reading store, schema, IndexedDB connection/save + legacy fallback
        readerRepository.ts       # IReaderRepository over TinyBase reading tables
        reactiveTables.ts         # Svelte-reactive reading table bridge
      dictionary/
        schema.ts                 # per-Language dictionary tables, seeding, concrete IndexedDB persisted store
        dictionaryRepository.ts   # IDictionaryRepository over one dictionary store
        lazyDictionaryRepository.ts # per-Language lazy loading/status/subscription
        conversion.ts             # Wiktionary TSV -> Dictionary seed conversion + pinned source metadata
        seed.ts                   # generic /dictionaries/<code>.seed lazy loader
      sync/
        controller.ts             # client sync controller: WsSynchronizer transport, reconnect and SyncStatus port
    app/                          # composition root only
      bootstrap.ts                # wires adapters, repositories, UoW, services; no default seeding
      session.ts                  # resolves current User from localStorage (legacy adoption or UUID)
      context.ts                  # Svelte context getServices/setServices
      ServicesProvider.svelte     # provides injected Services to the route tree
      server/
        syncServer.ts             # server-only: /sync WebSocket WsServer + node:sqlite per-channel persistence
        devSyncPlugin.ts          # Vite dev plugin mounting createSyncServer on Vite's HTTP server
        productionServer.ts       # production HTTP server owning sync + app handler delegation
        productionEntry.ts        # production Node entry: PORT/HOST, handler, signals, build output next to handler.js
    test-utils/                   # shared test runtime, fixtures and indexedDb helpers
```

Library tests live in sibling `__tests__/` directories beside their production modules; route page/component specs stay colocated with routes; shared test utilities stay in `src/lib/test-utils/`. `pnpm dictionary:build` (`scripts/build-dictionary.ts`) writes the seed asset and updates the generated manifest, so the manifest is build output rather than a hand-maintained Language registry.

The server-only sync module (`src/lib/app/server/syncServer.ts`) is built by `createSyncServer(httpServer, { databasePath? })`: it attaches only to `/sync/...` HTTP upgrades (stripping the prefix so `/sync/user/1` is channel `user/1`), creates a no-server `WebSocketServer`, a TinyBase `WsServer` with one schema-less `MergeableStore` per channel persisted through `createCustomPersister` over `node:sqlite`, and a `tinybase` table row keyed by channel path in WAL mode (see [ADR-0005](./adr/0005-server-sync-endpoint-with-sqlite.md)). Closing the handle removes the upgrade listener, closes the WebSocket server and closes SQLite. `src/lib/app/server/devSyncPlugin.ts` mounts the same module on Vite's dev HTTP server during `configureServer` (leaving Vite HMR upgrades untouched) and closes it when the dev HTTP server closes or Vite's `closeServer` runs; `pnpm dev` stays `vite dev`. `src/lib/app/server/productionServer.ts` creates the production HTTP server, mounts sync on it and delegates non-sync requests to the supplied handler, and `src/lib/app/server/productionEntry.ts` loads the built adapter-node `build/handler.js`, reads `PORT`/`HOST`, and closes sync, SQLite and the HTTP server on SIGINT/SIGTERM. `pnpm build` runs the app build and a second server build (`vite.server.config.ts`) writing `build/productionEntry.js` next to `build/handler.js`. The container runs `node build/productionEntry.js` with `SYNC_DATABASE_PATH=/data/sync.sqlite` on a named volume. The client controller (`src/lib/adapters/sync/controller.ts`) wraps TinyBase's client-side `WsSynchronizer` over a same-origin `/sync/user/<id>` WebSocket URL with injectable transport/event/retry seams; it implements the framework-free `ISyncStatus` port (`synced`, `syncing`, `offline`, `error`) and owns reconnect/backoff and lifecycle cleanup. The local reading store is a TinyBase `MergeableStore` over the unchanged reading tables schema in the same `langonoww` IndexedDB database with merge metadata in object store `m`; legacy `t`/`v` data loads through a read-only fallback into fresh merge stamps and `hasExistingLocalReadingData()` recognizes both formats. App bootstrap opens the local reading store and creates services, then creates and starts sync non-fatally for the session User (`/sync/user/<id>`) and exposes status through `Services.sync` for the AppShell indicator; `sync: false` disables it with an inert offline status. Playwright e2e runs this real production entry on `PORT=4173` with a throwaway `SYNC_DATABASE_PATH=db/e2e-sync.sqlite` cleared before each run instead of `vite preview`; only `src/lib/app/server` may import Node, `ws` or TinyBase server packages.

Deleted concepts: no separate dictionary support layer (`src/lib/dictionary/` or `#lib/dictionary/*`; conversion, manifest build support and seed loading all live in `src/lib/adapters/dictionary/` and `scripts/build-dictionary.ts`), no `src/lib/composition/`, no `src/lib/routing/`, no `src/lib/adapters/db.ts` barrel, no empty `src/lib/index.ts`, no defaults module, no hardcoded default User in routes, no generic persisted-store connection factory (`src/lib/adapters/store/connection.ts`), no standalone service Unit of Work implementation or TinyBase transaction wrapper (`src/lib/services/unitOfWork.ts`, `src/lib/adapters/store/tinybaseTransaction.ts`). Each store adapter owns its IndexedDB persister concretely; the production reading store opener takes no arguments, seeds no defaults and returns a narrow reading connection whose explicit save is owned internally by the adapter Unit of Work. The generated manifest in `src/lib/catalogue/` owns supported Languages, default Language and seed versions. The session helper (`src/lib/app/session.ts`) owns the current User id source (`localStorage` key `langonoww.user`): it adopts legacy User `'1'` only when existing local reading data is present and otherwise generates and persists a UUID. The root layout resolves the User through the session helper and passes only `{ user }` to bootstrap; routes own browser preference and shell and import only `#lib/catalogue/languages` from the catalogue. Bootstrap keeps minimal optional test-only reading database name, dictionary database name resolution, dictionary seed overrides and sync configuration (`sync: false` disables sync; injected `createController`/URL/WebSocket/retry seams replace the real controller) so browser integration tests stay isolated. In production/development missing sync configuration starts the real client sync controller non-fatally after the local reading store opens; controller creation or start failures switch `Services.sync` to `error` without blocking rendering, reading or local persistence. `Services.sync` is the framework-free sync service (`getStatus()`/`subscribe()`), and `AppShell.svelte` renders one subtle reactive `role="status"` indicator for `synced`, `syncing`, `offline` (saved locally) and `error` (sync failed).

## Query trace: render the Texts list for Spanish

1. **Composition entry** — `src/routes/+layout.svelte` awaits `session.resolveCurrentUser()` (`src/lib/app/session.ts`) and passes the resolved User to `bootstrap({ user })` from `src/lib/app/bootstrap.ts`. The session helper reads `localStorage` key `langonoww.user`; when absent it checks for existing local reading data in either legacy `t` tables or persisted mergeable `m` table stamps, adopting legacy User `'1'` only if present, otherwise generating and persisting a UUID. Bootstrap reads supported Languages and their manifest seed versions from `src/lib/catalogue/languages.ts`, opens only the reading store with `openReadingStore()` via `adapters/reading/schema.ts` (no arguments, no seeding of Users, Languages or Readers, concrete IndexedDB persister owned by the adapter, `MergeableStore` with legacy fallback and no boot save), creates `createReaderRepository` with `createReactiveReadingTables`, creates the lazy dictionary repository (loading each Language's `/dictionaries/<code>.seed` through `adapters/dictionary/seed.ts` when stale or missing) and the adapter Unit of Work from the reading connection, and exposes `Services` through `app/ServicesProvider.svelte` + `app/context.ts`. Optional reading database name, dictionary database name, seed and sync overrides remain narrowly at bootstrap for isolated browser integration tests. After opening the local store and creating services, bootstrap creates and starts the sync controller for the session User (same-origin `/sync/user/<id>` by default) non-fatally; it never blocks first render or local reads/writes. `AppShell` subscribes to `services.sync` and shows the reactive status indicator.
2. **Route asks injected services** — `src/routes/[lang]/texts/+page.svelte` calls `context.getServices()`, derives `{ language, languageCode }` from `src/routes/languageScope.ts`, and reads `services.reader.getReader(scope.language)` and `services.getTextUnfamiliarStats(text)`.
3. **Service** — services are constructed for the current User and derive the Reader id internally with `domain.readerIdFor`; `src/lib/services/reader.ts` calls `uow.readers.get(readerId)` for the Language, and `getTextUnfamiliarStats` lives in `src/lib/services/text.ts`.
4. **Port to adapter** — `IReaderRepository` (`services/ports.ts`) is implemented by the private class behind `createReaderRepository` (`adapters/reading/readerRepository.ts`). It reads the tables callback supplied by `createReactiveReadingTables` (`adapters/reading/reactiveTables.ts`), reconstituting `domain.Reader`, `Text`, `TextWord` and `Word` through `src/lib/domain/reader.ts`.
5. **Storage** — `reactiveTables.ts` subscribes to TinyBase table listeners over the reading store (`reading/schema.ts`, a `MergeableStore` with the same schema). Svelte consumers re-render when committed rows change. Reader creation/save writes the needed `users` and `languages` rows as well as the Reader so existing data remains readable without boot seeding; explicit `save()` writes mergeable content and stamps to IndexedDB object store `m` (legacy `t`/`v` data is read once into fresh stamps and ignored after mergeable metadata exists).
6. **Dictionary read and Reader ensure (separate paths)** — `AppShell.svelte` calls `services.dictionary.ensureLoaded(scope.language)` and `services.reader.ensureReader(scope.language)`. `src/lib/services/dictionary.ts` delegates through `IDictionaryRepository` to `createLazyDictionaryRepository`; it opens only `langonoww-dictionary-<code>` through `adapters/dictionary/schema.ts` (fetching/seeding only when stale or missing), then wraps it with `createDictionaryRepository` (`adapters/dictionary/dictionaryRepository.ts`) to read and cache a `domain.Dictionary`. Reader queries never persist Dictionary stores. `ensureReader` is idempotent: it creates and saves the current User's Reader for that Language only when missing, leaving existing Texts, Words, statuses, Seen counts and completions untouched.

## Command trace: mark a Word Known

1. **UI action** — a Word button in `src/routes/[lang]/texts/[id]/+page.svelte` calls `services.word.markWordKnown(language, wordId)`; the service derives the Reader id from the current User and Language.
2. **Service** — `src/lib/services/word.ts` runs the command inside `uow.execute(async (uow) => { ... })` through the `IUnitOfWork` port in `src/lib/services/ports.ts`.
3. **Begin transaction** — the concrete Unit of Work in `src/lib/adapters/unitOfWork.ts` starts a TinyBase transaction directly on the reading connection's store. Services never import TinyBase or any adapter.
4. **Load aggregate** — the work callback uses `getRequiredReader` (`services/reader.ts`) and `uow.readers.get`, hitting `createReaderRepository` again; missing Reader/Word throws typed `NotFoundError` from `services/errors.ts`.
5. **Domain mutation** — `Word.markAsKnown()` in `src/lib/domain/reader.ts` updates status and Seen count according to domain rules.
6. **Repository save** — `uow.readers.save(currentReader)` writes normalized rows (`users`, `languages`, `readers`, `texts`, `text_words`, `words`) through the same reading repository; `text_words` and all persisted names are unchanged.
7. **Commit and persist** — when the callback resolves, the adapter Unit of Work finishes the TinyBase transaction and awaits the reading connection's explicit `save()` once; save errors propagate to the caller. On a thrown error it rolls back the TinyBase transaction and skips save. TinyBase auto-persisting is not enabled; Dictionary databases are never touched on this path.

## Server sync flow: channel load and persist

1. **Mount** — development mounts the shared module through the Vite plugin in `vite.config.ts` (`src/lib/app/server/devSyncPlugin.ts`, `configureServer` attaches `createSyncServer` to Vite's HTTP server and closes it on server close); `vite dev` keeps HMR and only `/sync` upgrades are consumed. Production runs `node build/productionEntry.js`, built alongside `build/handler.js` by `pnpm build`: `src/lib/app/server/productionEntry.ts` loads the SvelteKit adapter-node handler, reads `PORT` (default 3000) and `HOST` (default `0.0.0.0`), and `productionServer.ts` creates the HTTP server with `createSyncServer` attached and delegates non-sync requests to the handler. `SYNC_DATABASE_PATH` selects the SQLite file (Docker Compose sets `/data/sync.sqlite` on the `sync-data` volume). The module opens `node:sqlite` in WAL mode, ensures the `tinybase` table exists, registers an `upgrade` listener and returns `{ close }`.
2. **Upgrade** — an HTTP upgrade whose URL starts with `/sync/` is rewritten to its channel path (for example `/sync/user/1` becomes `/user/1`) and handed to the no-server `WebSocketServer`; all other upgrades return immediately without consuming the socket.
3. **Channel sync** — TinyBase `WsServer` calls `createPersisterForPath(pathId)`, which creates a schema-less `MergeableStore` and a `createCustomPersister` over SQLite prepared statements. `WsServer` starts auto-load then auto-save then client sync, so existing channel JSON is restored before merges broadcast.
4. **Persist and close** — TinyBase writes the encoded mergeable content JSON into the `tinybase` row keyed by channel path (`_id`, `store`). `close()` removes the upgrade listener, destroys `WsServer` (flushing channel persisters and closing sockets) and closes the SQLite database. On production SIGINT/SIGTERM the entry closes sync/SQLite and the HTTP server, then exits.

## Client sync controller flow

`src/lib/adapters/sync/controller.ts` (`createSyncController`) wraps a TinyBase `WsSynchronizer` over a `MergeableStore` and implements the inverse dependency on the framework-free status port in `src/lib/services/ports.ts` (`ISyncStatus`: `getStatus()` plus `subscribe(listener)` with `SyncStatus = synced | syncing | offline | error`). Composition (`src/lib/app/bootstrap.ts`) injects the reading store, current session User id and browser WebSocket/event defaults (or test-supplied `createController`/WebSocket/retry/event seams, or `sync: false` for an inert offline status with no sockets or timers); Node tests inject the `ws` WebSocket constructor, retry delays/limit, online/visibility event targets and online/visible probes. Bootstrap exposes the controller through `Services.sync` via the framework-free sync service (`src/lib/services/sync.ts`) and starts it non-fatally after the local store opens and services exist; creation/start failure becomes an `error` status and never blocks reading or local persistence. Status derivation combines socket connection state (`connecting`/`open`/`closed`), synchronizer transfer status (`Loading`/`Saving`/`Idle`) and synchronizer ignored errors: `syncing` while connecting or transferring, `synced` when open and idle after sync, `offline` when stopped or disconnected while offline (local data remains saved), and `error` when a connection or sync fails while online. Failed connections, sync errors and teardown errors never reject into the app; `onIgnoredError` is converted to status and cleared only after server communication resumes or a new connection opens.

On socket close/error while online the controller destroys the stale attempt and reconnects with capped exponential backoff (`initialDelayMs`, `maxDelayMs`, `factor`, optional `maxAttempts`), resetting backoff after a healthy connection/sync. Browser `online` and hidden-to-visible `visibilitychange` events trigger an immediate retry, while `offline` tears down the active attempt and reports `offline` until connectivity returns. `start()` attaches listeners and connects; `stop()` removes listeners, clears retry timers, destroys the active synchronizer/socket and reports `offline`; `destroy()` is permanent and clears subscribers. Generation/attempt guards discard stale open/setup callbacks so late errors from torn-down sockets cannot affect newer attempts.

`AppShell.svelte` subscribes to `services.sync` with Svelte's `createSubscriber` and renders a single subtle status indicator (Synced, Syncing, Offline (saved locally), Sync failed (saved locally)) that updates reactively without opening sockets in UI tests. Playwright e2e runs `build/productionEntry.js` as the app server on `PORT=4173` with a throwaway `SYNC_DATABASE_PATH=db/e2e-sync.sqlite` cleared before each run, and the sync journey simulates moving to a fresh browser by injecting the first context's `langonoww.user` value into the fresh context before first load (there is no authentication yet). See [ADR-0005](./adr/0005-server-sync-endpoint-with-sqlite.md).
