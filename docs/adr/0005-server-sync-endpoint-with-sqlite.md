# Server sync endpoint with SQLite persistence

_Status: accepted._

## Context

Reading data lives only in each browser's IndexedDB, so clearing site data or switching devices loses progress. Sync must keep local-first behaviour, run in the existing single Node process and share the existing origin without disrupting Vite HMR or other WebSocket upgrades. The server needs durable storage that survives restarts and accepts whatever tables and cells future client versions sync.

## Decision

### Sync transport and server module

- The server-only app composition module `src/lib/app/server/syncServer.ts` (`createSyncServer(httpServer, { databasePath? })`) attaches sync to an existing Node HTTP server. It lives under `src/lib/app/server` and is the only production area allowed to import Node modules, `ws` or TinyBase server packages.
- It creates a `WebSocketServer` in `noServer` mode, a TinyBase `WsServer` and one schema-less `MergeableStore` per sync channel path through `createPersisterForPath`. `WsServer` owns channel loading/saving and starts sync only after the channel store has loaded from SQLite.
- The module listens for HTTP `upgrade` requests and handles only URLs under `/sync` (`/sync/<channel>`), stripping the `/sync` prefix so a client connecting to `/sync/user/<id>` synchronizes channel `user/<id>`. Other upgrade requests are left untouched for Vite HMR or any other listener.
- The channel stays a single opaque whole-reading-store channel (`user/<id>`, currently User `1`) and is not split per Language or per Reader yet. The path-based setup allows more channels later without changing transport.
- Closing the returned handle removes the upgrade listener, destroys the `WsServer` (closing connected sockets and flushing pending persister saves) and closes the SQLite database. `createSyncServer` accepts a configurable `databasePath` or falls back to `SYNC_DATABASE_PATH`, then to the gitignored `db/sync.sqlite`.

### SQLite persistence

- The database uses Node's built-in `node:sqlite` `DatabaseSync` in WAL mode. The parent directory is created if missing. The database is initialized (WAL pragma and table creation) before clients can connect.
- SQLite is an opaque sync store, not a relational model: one `tinybase` table holds one row per channel path in `_id` with TinyBase's encoded mergeable-store JSON in `store`. No server-side querying, reporting or relational schema is built over it.
- TinyBase's stock `createSqliteNodePersister` JSON mode hardcodes the single row id `_` in its `tinybase` table, so by itself it cannot scope one row per channel in one table. The server instead builds a per-channel `createCustomPersister` over prepared `node:sqlite` statements that reads and writes the same TinyBase mergeable JSON content format (including merge metadata) under the channel path. This preserves restart durability and merge metadata while meeting the one-row-per-channel requirement. There is no polling or external database-change listener; only the server process writes sync rows.

### Development and production mounting

- Development keeps `pnpm dev` as `vite dev` with HMR. A Vite plugin (`src/lib/app/server/devSyncPlugin.ts`, registered in `vite.config.ts`) attaches the shared `createSyncServer` module to Vite's HTTP server during `configureServer`. Because `createSyncServer` only consumes `/sync` upgrades, Vite's HMR upgrade listener and other upgrades are untouched. The plugin closes the sync server when the dev HTTP server closes and in Vite's `closeServer` hook.
- Production uses a custom Node entry (`src/lib/app/server/productionEntry.ts`) with a testable server factory (`src/lib/app/server/productionServer.ts`). It owns an HTTP server, mounts the same shared `createSyncServer` module, and delegates every non-sync request to the built SvelteKit adapter-node handler (`build/handler.js`, resolved next to the entry). It reads `PORT` (default 3000) and `HOST` (default `0.0.0.0`). On SIGINT/SIGTERM it closes the sync server (flushing persister writes and closing SQLite), closes the HTTP server, and exits cleanly.
- `pnpm build` runs the SvelteKit/adapter-node build and then a second Vite SSR build (`vite.server.config.ts`) that compiles the shared server module and entry into plain ESM JavaScript at `build/productionEntry.js`, without clearing the adapter-node output and with only runtime dependencies (`tinybase`, `ws`) and Node built-ins left external. Production does not need TypeScript or `tsx` at runtime.
- Docker Compose runs `node build/productionEntry.js` (also the image's default `CMD`) with `SYNC_DATABASE_PATH=/data/sync.sqlite` and a named `sync-data` volume mounted at `/data` so the SQLite file and its WAL files survive container restarts and redeploys. The Dockerfile build runs `pnpm build`, which now includes the server build step.

### Client and trade-offs

- Clients use a `MergeableStore` and TinyBase's `WsSynchronizer`/`WsServer` sync protocol. Conflict resolution is TinyBase's cell-level last-write-wins CRDT with merge metadata persisted on both client and server. This is accepted because a User is not expected to edit from two devices at once; stale old devices are not specially handled. Duplicate-Word and counter (Seen count, completion count) conflict redesign is out of scope.
- The local reading store is now a `MergeableStore` with the unchanged reading tables schema in the same `langonoww` IndexedDB database through `createIndexedDbPersister`. Merge metadata lives in object store `m` alongside content; existing legacy `t`/`v` reading data loads transparently through a read-only fallback into fresh stamps and is never saved on boot, and once mergeable metadata exists (including a saved empty store) legacy fallback is skipped so stale data cannot be resurrected. This changes the local IndexedDB format one-way once saved; sync itself is not started until composition wiring in #139.
- The client sync controller lives in `src/lib/adapters/sync/controller.ts` and wraps `WsSynchronizer` over a same-origin `/sync/user/<id>` WebSocket URL (browser `WebSocket` by default, injectable in tests). It exposes lifecycle (`start`, `stop`, `destroy`) and the framework-free `ISyncStatus` port in `src/lib/services/ports.ts` with the app vocabulary `synced`, `syncing`, `offline` and `error`. It observes socket open/close/error itself alongside synchronizer loading/saving/idle status because `WsSynchronizer` does not auto-reconnect and persister status does not represent socket connectivity. Sync/connection errors are converted to `error` status and never reject into the app; local IndexedDB use stays independent.
- On disconnect while online the controller retries with capped exponential backoff (injectable `initialDelayMs`, `maxDelayMs`, `factor`, `maxAttempts`) and resets backoff after a healthy connection/sync. Browser `online` and hidden-to-visible `visibilitychange` trigger an immediate retry; `offline` reports `offline` and waits. Stale connection attempts are discarded and cleanup on `stop`/`destroy` clears listeners, timers and sockets. App bootstrap does not start the controller yet; wiring through `Services` and the AppShell indicator lands in #139.
- There is no authentication or authorization gate for now: the deployment is single-user and `/sync/...` channels are open. This is a deliberate, recorded gap for a later slice.
- Sync is single-process and single-replica; horizontal scaling and SQLite-to-Postgres migration are out of scope. The SQLite file (and its WAL files) must live on a persistent volume and be backed up operationally.

## Trade-offs

- Storing each channel as one opaque JSON blob is simple and schema-less, so clients can add fields before the server is redeployed, but SQLite cannot be queried relationally and updates rewrite the whole channel blob.
- Last-write-wins can lose a concurrent edit from a stale device; acceptable while a User edits from one device at a time.
- Open `/sync` channels are accepted for the current single-user deployment, but unauthenticated clients can read and write any channel path until an access gate is added.
- A custom persister duplicates a small amount of TinyBase's JSON persister plumbing to gain per-channel row scoping that the stock persister does not provide.

## Compatibility

The sync server is mounted on the same HTTP server and origin in development (`vite dev` plugin) and production (custom Node entry with `SYNC_DATABASE_PATH`, built by `pnpm build` and run by the container). The client sync adapter exists and is tested against the real server module in Node, but app bootstrap does not instantiate or start it yet. The local reading store is now a `MergeableStore` persisted through the existing IndexedDB persister with merge metadata under object store `m`; legacy `t`/`v` data loads via a read-only fallback into fresh stamps and `hasExistingLocalReadingData()` recognizes both formats, while seeding, Unit of Work transactions, services, routes and Dictionary persistence are unchanged. The local format change is one-way once saved; the sync mounting/deployment changes remain reversible. See [ADR-0003](./0003-hexagonal-architecture.md) for layer boundaries and [docs/tinybase.md](../tinybase.md) for sync conventions.
