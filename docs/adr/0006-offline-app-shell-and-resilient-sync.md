# Offline app shell, resilient sync and Dictionary recovery

_Status: accepted._

## Context

The reading and Dictionary stores are local-first, so stopping the server process should feel like offline mode rather than an application failure. Previously production precached every static asset (including tens of megabytes of Dictionary seeds) in one all-or-nothing install, fell back to a redirecting `/` route for offline navigation, reported server outages as sync errors, and permanently cached a failed lazy Dictionary load. Vite development (`pnpm dev`) dynamically imports generated client chunks and is not an offline target.

## Decision

### Production offline target and local preview

- Production is the offline target. `pnpm build` builds the app and `build/productionEntry.js`; `pnpm preview` runs `node build/productionEntry.js` with the sync server mounted on the local SQLite database (default `db/sync.sqlite`, override with `SYNC_DATABASE_PATH` and `PORT`). Document the flow as `pnpm build && pnpm preview`.
- `pnpm dev` remains `vite dev` and online-only. Offline behaviour is not expected from the dev server because its generated client chunks and HMR are not built or cached as production assets.
- Playwright e2e uses real production entries: the existing fixed `PORT=4173` server for normal journeys and an isolated `e2e/productionServer.ts` process fixture (ephemeral port, throwaway SQLite database in a temp directory) that can stop and restart the server process on the same port and database.

### Service worker and cache tiers

- `src/service-worker/index.ts` owns the offline shell and caches. Cache names are deployment-versioned for the shell and app assets (`langonoww-shell-${version}`, `langonoww-assets-${version}`) plus a persistent seed cache (`langonoww-seeds-v1`) that survives deployments.
- Install precaches versioned/immutable app assets and the non-seed static assets, but excludes `/dictionaries/*.seed`. It requires the real non-redirect 200 app-shell route `/offline` (served from `src/routes/offline/+page.svelte`) and treats individual optional app assets as best-effort (`Promise.allSettled`) so one failed asset does not abort offline setup.
- Install calls `skipWaiting()` and activate calls `clients.claim()` so the active worker controls pages promptly. Activate deletes obsolete `langonoww-*` caches while retaining the current shell/asset caches and the persistent seed cache.
- Fetch handling is same-origin GET only:
  - Navigation requests use a bounded network-first attempt (3s AbortController timeout), then exact cached navigation, then the cached `/offline` shell. Successful 200 navigations are cached for exact reuse; failed/non-200 responses are never cached.
  - App assets are cache-first. Other same-origin GET requests are network-first with cache fallback.
  - Dictionary seeds are network-first in the persistent seed cache and cached on first successful use. Seed URLs include `?v=<manifest seed version>` (`loadDictionarySeed(code, version)`), so a new manifest seed version misses the cache offline instead of being served an old cached seed as the new version; online it fetches and caches the new version without downloading unvisited Languages or other up-to-date seeds.

### Sync offline versus error semantics

- The status vocabulary remains `synced | syncing | offline | error`.
- Server unreachable, WebSocket construction failure, and socket error/close while the browser reports online now report `offline` (saved locally), not `error`. Retries continue quietly with capped exponential backoff and backoff resets after healthy sync.
- Genuine synchronizer/protocol/setup/start failures remain `error` (Sync failed (saved locally)) and are distinguishable from ordinary server outage. Ignored synchronizer errors clear when server communication resumes or a new connection opens.
- Browser `online` and hidden-to-visible `visibilitychange` still trigger immediate retry; browser `offline` tears down the active attempt and reports `offline`. Failed connections and teardown never reject into the app, and local reading persistence stays independent.

### Dictionary offline recovery

- `createLazyDictionaryRepository` no longer permanently caches `error`: a later `ensureLoaded` retries, concurrent attempts dedupe, and status subscribers are notified through `loading`/`ready`/`error` recovery.
- `openDictionaryStore` returns `{ store, refreshPending }`. If a Language already has a stored Dictionary and its required seed refresh fetch fails, it keeps the stored Dictionary usable and reports `refreshPending`, without fatal logging. A later `ensureLoaded` retries the refresh while status stays `ready`; a successful refresh replaces the store data.
- Initial missing/failed seed loads surface `error` status and the tooltip's Translations unavailable state. Expected offline fetch failures are non-fatal and quiet.
- `AppShell.svelte` retries the current Language's `ensureLoaded` when browser connectivity changes (`online`/`offline`) or sync status changes, so an unavailable Language and a pending refresh recover automatically without reload. Tooltip subscribers update reactively.

### Testing

- Node controller and real sync-server tests cover offline-on-outage, genuine error preservation, quiet retry, reconnect reconciliation and immediate online/visibility retry.
- Browser integration and route/component specs cover retryable lazy Dictionary loading, stale seeded fallback, reactive recovery and AppShell retry through injected loaders/services/sync status.
- Playwright production-entry fixture tests cover hard reloads, unvisited deep links, new tabs, local reading edits surviving reload, offline status, cached Translations offline, unavailable Language recovery and server-restart reconciliation into a fresh browser with the same User identity.

## Trade-offs and out of scope

- No offline support for `pnpm dev`/Vite HMR; no full PWA installability, manifest/icons, push notifications or background sync while the app is closed.
- Unvisited Language seeds are not precached; first use must happen online at least once for that Language to be available offline.
- No changes to sync conflict resolution, authentication/user identity, server SQLite schema/transport, per-Language sync channels or multi-replica deployment.
- Local reading/Dictionary IndexedDB formats and the domain glossary are unchanged.
