# Test suite audit and target strategy

_Status: proposed from #90 design session. Do not implement the refactor in #90; migration tickets below carry the work._

_Historical snapshot: the inventory and file paths below record the pre-refactor state at #90. Later issues (#98–#103 and #141–#148) moved library tests into sibling `__tests__/` directories, removed the separate dictionary layer, introduced the manifest catalogue, session boot and adapter-owned Unit of Work, removed boot-time default seeding, and retained legacy local User `'1'` adoption. Use [docs/architecture.md](../architecture.md), [docs/tinybase.md](../tinybase.md) and `.cursor/rules/testing.mdc` for the current layout; do not treat the paths below as current files._

## Why

Each new feature currently touches many test files across domain, services, adapters, browser specs and e2e. The hexagonal refactor review also found service tests passing against mocks while the real TinyBase repository threw on a missing Reader — a contract divergence. The target is fewer, clearer seams: all business behaviour is verified once through Services over real in-memory adapters, adapters verify plumbing only, UI behaviour lives in route page specs, and e2e keeps a small set of critical cross-layer journeys.

## Current inventory

### Vitest projects (`vite.config.ts`)

| Project               | Include                            | Environment                                       | Files      | Tests                   | Measured cost                     |
| --------------------- | ---------------------------------- | ------------------------------------------------- | ---------- | ----------------------- | --------------------------------- |
| `unit`                | `src/**/*.test.ts`                 | Node                                              | 24         | 235                     | ~3.1s                             |
| `integration`         | `src/**/*.svelte.test.ts`          | Browser (Playwright chromium)                     | 3          | ~8                      | ~2.6s combined with `client`      |
| `client`              | `src/**/*.spec.ts`                 | Browser (Playwright chromium)                     | 8          | ~31                     | ~2.6s combined with `integration` |
| e2e (`pnpm test:e2e`) | `e2e/*.feature` via playwright-bdd | Built app (`pnpm build` + `preview`) + Playwright | 5 features | 37 scenarios / 42 tests | ~1m53s including build            |

### File inventory

| File                                                                                                                                                 | Lines | Tests        | Runtime            | What it covers                                                                                                      | Owner after audit                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/lib/domain/domain.test.ts`                                                                                                                      | 701   | 49           | Node               | Reader/Word/Text state transitions, seen counts, completion, validation, reconstitution                             | Mostly duplicated by Services; keep only invariants not reachable through Services                          |
| `src/lib/domain/dictionary.test.ts`                                                                                                                  | 219   | 8            | Node               | Dictionary/entry/translation validation and lookup helpers                                                          | Trim to value-object/dictionary construction invariants                                                     |
| `src/lib/domain/compareText.test.ts`                                                                                                                 | 10    | 1            | Node               | Text comparison helper                                                                                              | Keep (pure domain algorithm)                                                                                |
| `src/lib/domain/modules.test.ts`                                                                                                                     | 135   | 8            | Node               | Domain module surface/import checks                                                                                 | Keep (architecture)                                                                                         |
| `src/lib/services/services.test.ts`                                                                                                                  | 879   | 63           | Node               | Reader/Text/Word rules over `MockUnitOfWork`                                                                        | Re-target to real in-memory adapters; split by use-case area last                                           |
| `src/lib/services/dictionary.test.ts`                                                                                                                | 90    | 4            | Node               | Dictionary service over `MockDictionaryRepository`                                                                  | Re-target to real dictionary store; absorb dictionary lookup rules from adapter test                        |
| `src/lib/services/injected.test.ts`                                                                                                                  | 92    | 3            | Node               | Services bound to injected ports                                                                                    | Fold into service suites/harness                                                                            |
| `src/lib/services/readModels.test.ts`                                                                                                                | 41    | 2            | Node               | Unfamiliar stats and completion summary read models                                                                 | Keep, or absorb into completion/unfamiliar service suites                                                   |
| `src/lib/test-utils/services.test.ts`                                                                                                                | 46    | 3            | Node               | Test doubles (`MockUnitOfWork`, `MockDictionaryRepository`) behaviour                                               | Trim once fakes are failure-injection only                                                                  |
| `src/lib/adapters/repository.test.ts`                                                                                                                | 497   | 19           | Node               | Row round-trips, legacy shapes, Reader scoping, load legacy data, `services over TinybaseRepository`                | Delete legacy block and services block; consolidate round-trips                                             |
| `src/lib/adapters/uow.test.ts`                                                                                                                       | 111   | 7            | Node               | Commit, rollback, persist-once, store wiring/isolation                                                              | Keep UoW semantics and one isolation test                                                                   |
| `src/lib/adapters/dictionaryRepository.test.ts`                                                                                                      | 152   | 6            | Node               | Dictionary reconstitution, lookup/ranking/senses, seed refresh, store isolation                                     | Move lookup/ranking/senses to Services; drop store-isolation duplicate; keep reconstitution + cache refresh |
| `src/lib/adapters/db.test.ts`                                                                                                                        | 426   | 14           | Node               | Raw adds, `seedDefaults`, `migrateLegacyData`, `seedDictionary`, reading-store schema                               | Delete raw adds and legacy migration; keep seedDefaults/seedDictionary/schema                               |
| `src/lib/adapters/db.svelte.test.ts`                                                                                                                 | 391   | 6            | Browser            | Persisted IndexedDB stores, stale dictionary cleanup, boot migration/persistence, seed refresh, database separation | Delete legacy migration/stale-table tests; keep IndexedDB separation and seed refresh/persistence           |
| `src/lib/adapters/repository.svelte.test.ts`                                                                                                         | 99    | 3            | Browser            | Reactive TinyBase read path and Svelte consumer updates                                                             | Keep 1–2 focused reactive adapter tests                                                                     |
| `src/lib/composition/bootstrap.svelte.test.ts`                                                                                                       | 192   | 3            | Browser            | Boot opens isolated stores, wires services, legacy migration, reading-only persistence                              | Shrink to wiring smoke (1–2 tests); drop migration/persist-only duplicates                                  |
| `src/lib/app/languages.test.ts`                                                                                                                      | 48    | 4            | Node               | Language catalog helpers                                                                                            | Keep                                                                                                        |
| `src/lib/app/AppShell.spec.ts`                                                                                                                       | 66    | 1            | Browser            | App shell rendering                                                                                                 | Keep                                                                                                        |
| `src/lib/dictionary/{artifact,conversion,seed}.test.ts`                                                                                              | 252   | 12           | Node               | Dictionary build/conversion/seed helpers                                                                            | Keep                                                                                                        |
| Static boundary/lint tests (`layerBoundaries`, `packageImports`, `relativeImportPaths`, `internalImportStyle`, `returnTypeLint`, `route-boundaries`) | 663   | 31           | Node               | Architecture and import rules                                                                                       | Keep                                                                                                        |
| `src/routes/**/page.svelte.spec.ts`                                                                                                                  | 678   | 21           | Browser            | Page rendering and interaction for texts, add, text detail, completion, words                                       | Keep; absorb UI behaviour converted from e2e                                                                |
| `src/routes/routing.spec.ts`                                                                                                                         | 61    | 4            | Browser            | Routing behaviour                                                                                                   | Keep                                                                                                        |
| `src/demo.spec.ts`                                                                                                                                   | 7     | 1            | Browser            | Demo component                                                                                                      | Delete if demo route/component is obsolete                                                                  |
| `e2e/texts.feature`                                                                                                                                  | 249   | 16 scenarios | Playwright + build | Upload/list/read/complete, unfamiliar stats, summaries, persistence                                                 | Keep only critical journeys; move UI detail to page specs                                                   |
| `e2e/words.feature`                                                                                                                                  | 76    | 7 scenarios  | Playwright + build | Word statuses, seen counts, persistence                                                                             | Keep only critical journeys                                                                                 |
| `e2e/translations.feature`                                                                                                                           | 66    | 5 scenarios  | Playwright + build | Dictionary translations shown                                                                                       | Keep one critical journey if full-stack wiring matters                                                      |
| `e2e/routing.feature`                                                                                                                                | 65    | 7 scenarios  | Playwright + build | Navigation between routes                                                                                           | Convert to route/page specs; e2e unnecessary                                                                |
| `e2e/persistence.feature`                                                                                                                            | 34    | 2 scenarios  | Playwright + build | Offline persistence and reload                                                                                      | Keep one reload/persistence journey                                                                         |
| `e2e/demo.test.ts`                                                                                                                                   | 7     | 1            | Playwright         | Demo                                                                                                                | Delete with demo cleanup                                                                                    |

### Observed problems

- Business rules are asserted in `domain.test.ts`, `services.test.ts`, `repository.test.ts`, `dictionaryRepository.test.ts`, page specs and e2e — the same rule has several owners.
- Service tests use mocks, so fake behaviour can diverge from the TinyBase adapters (`services over TinybaseRepository` was a 2-test patch for one such drift).
- Adapter tests assert domain rules (dictionary lookup, form resolution, ranking, senses; completion/seen transitions) instead of plumbing.
- Legacy migration coverage guards a path with no real users and duplicates across `db.test.ts`, `db.svelte.test.ts`, `repository.test.ts`, and `bootstrap.svelte.test.ts`.
- E2E spends ~2 minutes proving UI feedback and navigation details that route page specs can prove in seconds; it runs a full production build per run.

## Decisions from the design session

1. **Deliverable**: this audit doc committed in the repo plus ordered child tickets. No refactor inside #90.
2. **Layer ownership**:
   - Domain unit tests: only pure logic/invariants awkward or impossible to reach through Services (value-object construction/validation, pure algorithms, completion transition, reconstitution parsing where still adapter-relevant).
   - **Services tests own all Reader/Text/Word/Dictionary behaviour rules.**
   - Adapter tests own persistence plumbing only: store schema, seed/migration plumbing that remains, round-trips, UoW commit/rollback/persist semantics, Dictionary store isolation, IndexedDB persistence, TinyBase reactive read path.
   - Route page specs own Reader-visible UI behaviour per route.
   - E2E owns critical cross-layer journeys only.
3. **Services test substrate = Approach A**: run service tests against real in-memory TinyBase adapters (reading store + dictionary store) in Node. Hand-written fakes stay only for failure/error injection a real in-memory adapter cannot produce (e.g. `persist` rejection, missing Dictionary row, rollback observation).
4. **Adapter test runtime**: in-memory TinyBase plumbing runs in the Node `unit` project. Browser `integration` keeps only genuinely browser/IndexedDB/persister/reactivity concerns.
5. **Vitest projects stay three**: `unit`, `integration`, `client`; `integration` becomes a slim IDB/persister/reactive suite.
6. **Legacy migration is dead weight**: delete code and tests — `migrateLegacyData`, its `openReadingStore` call, legacy reconstitution branches for missing `seen`/completion/language-less rows, and stale `dictionaries` table cleanup from ADR-0002. Fresh-start databases only. Update ADR-0002 accordingly.
7. **Adapter/composition trims**: delete duplicated legacy/repository blocks; move dictionary lookup/ranking/senses to Services; drop duplicated store-isolation tests; keep `repository.svelte.test.ts` slim in `integration`; shrink bootstrap to wiring smoke.
8. **E2E cap**: keep ~4–6 critical journeys. New features do not add e2e unless they introduce a new critical cross-layer journey; other Reader-visible behaviour goes to route `page.svelte.spec.ts`.
9. **"Fewer files per feature" is a heuristic, not a hard rule**: a typical feature should touch a Services test file and at most one route page spec; adapters only on persistence plumbing change; e2e almost never.
10. **Ordering**: pure deletion first (legacy), then risk reduction (real-adapter services coverage), then adapter slimming, then e2e conversion, then services test reorganisation.

## Target test map

| Behaviour                                                                                                                                                     | Owned at                              | Project / files                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------- |
| Domain pure logic/algorithms (text comparison, validation invariants not reachable through Services)                                                          | Domain unit                           | `unit`; `src/lib/domain/*.test.ts`                                                     |
| Reader/Text/Word/Dictionary rules, seen counts, completion, unfamiliar stats, lookup/ranking/senses, query/command contracts (`undefined` vs `NotFoundError`) | Services                              | `unit`; `src/lib/services/*.test.ts` over real in-memory reading + dictionary adapters |
| Service failure semantics (persist failure, rollback observation)                                                                                             | Services with failure-injection fakes | `unit`; services suites + `test-utils`                                                 |
| Persistence plumbing: schema, `seedDefaults`, `seedDictionary`, row round-trips, Reader scoping, UoW commit/rollback/persist-once, Dictionary store isolation | Adapter unit                          | `unit`; `src/lib/adapters/{repository,uow,dictionaryRepository,db}.test.ts`            |
| IndexedDB persistence/boot save, seed-version refresh across databases, reactive read path                                                                    | Adapter integration                   | `integration`; `src/lib/adapters/{db,repository}.svelte.test.ts`                       |
| Composition wiring (isolated stores, app defaults, Services injection)                                                                                        | Composition smoke                     | `integration`; `src/lib/composition/bootstrap.svelte.test.ts`                          |
| Route UI rendering and interaction                                                                                                                            | Page interaction                      | `client`; `src/routes/**/page.svelte.spec.ts`                                          |
| Critical full-stack journeys (persist across reload, add→read→complete, word status, translation lookup)                                                      | E2E                                   | `e2e/` ~4–6 scenarios                                                                  |
| Architecture/import/lint rules, dictionary build helpers, app catalog                                                                                         | Static/helper unit                    | `unit`                                                                                 |

## Ordered migration tickets

Each ticket is independently shippable and should leave the suite green.

### 1. Remove legacy migration code and tests (#98)

- Delete `migrateLegacyData` and its call in `openReadingStore`; delete stale `dictionaries`/`dictionary_entries` table cleanup for old `langonoww` databases.
- Delete legacy reconstitution branches (missing `seen`, missing completion fields, language-less Reader rows) and legacy-related tests in `db.test.ts`, `db.svelte.test.ts`, `repository.test.ts`, `bootstrap.svelte.test.ts`.
- Update ADR-0002 to drop stale-table cleanup/migration language.
- Acceptance: fresh stores behave identically; no legacy/migration code or tests remain; all suites pass.

### 2. Move Services tests onto real in-memory adapters (#99)

- Add a test harness that builds `createServices` over in-memory TinyBase reading + dictionary stores seeded with defaults.
- Re-target `services.test.ts`, `dictionary.test.ts`, `injected.test.ts` (and read-model use where appropriate) from `MockUnitOfWork`/`MockDictionaryRepository` to the real in-memory harness.
- Add Reader-not-found contract coverage through real adapters (queries return `undefined`/empty, commands throw `NotFoundError`).
- Delete the `services over TinybaseRepository` duplicate block in `repository.test.ts`; trim mocks in `test-utils/services.ts` to failure-injection helpers.
- Acceptance: services suites pass over real in-memory adapters; fakes only used to provoke failure paths; no mock/real contract gap for the covered commands/queries.

### 3. Trim adapter and composition tests to plumbing (#100)

- `repository.test.ts`: consolidate round-trip/legacy-shape narratives into table-driven plumbing tests; keep Reader scoping and missing Reader `undefined`.
- `dictionaryRepository.test.ts`: move lookup/ranking/senses/forms to Services; keep reconstitution-from-rows, `undefined` when absent, seed-version cache refresh; drop Dictionary-store-untouched duplicate.
- `uow.test.ts`: keep commit/rollback/persist-once and one store-isolation test.
- `db.test.ts`: delete raw add tests and migration; keep `seedDefaults`, `seedDictionary`, reading-store schema exclusion of dictionary tables.
- `bootstrap.svelte.test.ts`: shrink to wiring smoke (1–2 tests); drop migration/persist-only duplicates.
- Acceptance: adapter/composition suites assert plumbing only; no domain rule assertions remain in adapter tests.

### 4. Split adapter runtimes: Node plumbing vs browser integration (#101)

- Move in-memory adapter plumbing to Node `unit` (where not already).
- Slim `integration` browser specs to IndexedDB persistence/separation, boot save behaviour, seed refresh across databases, and 1–2 reactive read-path tests in `repository.svelte.test.ts`.
- Remove redundant `db.svelte.test.ts` cases covered by Node plumbing or composition smoke.
- Update `.cursor/rules/testing.mdc` if file-role wording needs tightening.
- Acceptance: `unit` runs all plumbing in Node; `integration` contains only browser-dependent specs; `pnpm test:int` stays fast.

### 5. Convert redundant e2e scenarios to browser page specs; cap e2e (#102)

- Keep critical journeys in e2e: add text → list/read → complete → persists across reload; word status cycle persists; dictionary translation shown; one offline/persistence journey (plus any must-have full-stack journey agreed during ticket).
- Convert unfamiliar-stat updates, completion summary details, links/back navigation, direct-visit/refresh variations, routing scenarios into existing/new route `page.svelte.spec.ts` files.
- Delete `e2e/demo.test.ts` and demo spec if demo is obsolete.
- Update `.cursor/rules/testing.mdc` e2e guidance to state the critical-journey cap.
- Acceptance: e2e ~4–6 scenarios, runtime drops substantially; converted Reader-visible behaviour still asserted in page specs.

### 6. Reorganise Services tests by behaviour area (#103)

- Split `services.test.ts` into readable domain-area suites (e.g. completeText, wordStatus/seenCounts, unfamiliarStats, texts, words, reader/language isolation) and absorb `injected.test.ts`, `readModels.test.ts` where they duplicate.
- Trim `domain.test.ts` to invariants not reachable through Services.
- Acceptance: a new feature normally touches at most one Services suite + at most one route page spec; suite names make ownership obvious.

## Outcome check for #90

- Inventory by layer/runtime/approximate cost: above.
- Duplicated coverage identified: above.
- Adapter tests redefined around plumbing: decisions 6, 7 and tickets 1, 3, 4.
- Slow/redundant e2e identified for page specs/removal: ticket 5.
- Target test map and ordered migration tickets: above; file each ticket as a child issue of #90 in order.
