# Hexagonal architecture layers and service boundaries

_Status: accepted._

## Context

Langonoww has domain rules for Readers, Texts, Words and Dictionaries, persistence in TinyBase, and a SvelteKit UI. Without explicit layer boundaries and injection seams, UI code reaches into storage, services duplicate domain validation, and tests need real persistence. The architecture keeps domain behaviour independent of frameworks and storage, and makes every dependency replaceable at the composition root.

For the folder map and annotated query/command traces, see [docs/architecture.md](../architecture.md).

## Decision

### Layer model and dependency direction

Production code is organised into these layers under `src/lib/`, with route-owned UI and app configuration outside it:

- **Domain** (`src/lib/domain/`): reader module (User, Reader, Text, TextWord, Word, tokenization, WordStatus, `readerIdFor`, text comparison), dictionary module (Dictionary, DictionaryEntry, Language, Translation) and validation. It has no framework or storage dependencies.
- **Services** (`src/lib/services/`): application use cases over domain objects, constructed for the current User and addressed by `Language`. Service methods derive the Reader id internally via `domain.readerIdFor`. They use service ports (`ports.ts`), the Unit of Work (`unitOfWork.ts`), errors and other service modules, and know nothing about adapters, app composition, Svelte or TinyBase. Text stats and completion summary read models live in the text service module.
- **Adapters** (`src/lib/adapters/`): grouped by capability: `store/` (persisted store connection, string-array parsing, TinyBase transaction capability), `reading/` (schema/seeding/open, reader repository, reactive reading tables bridge), and `dictionary/` (schema/seeding/open, TinyBase dictionary repository, lazy per-Language repository, Wiktionary conversion, pinned source metadata and generic Language-code seed loader). Adapters expose factory functions and keep concrete classes private. They may use TinyBase, IndexedDB and reactive framework helpers, but never app composition, UI, or service internals beyond service ports and the Unit of Work transaction capability.
- **App composition** (`src/lib/app/`): the composition root (`bootstrap.ts`), session helper (`session.ts`), Svelte services context (`context.ts`) and `ServicesProvider.svelte`. It is the only layer that wires adapters and services together. The session helper owns current User resolution from browser local storage (`localStorage` key `langonoww.user`), adopting legacy User `'1'` only when existing local reading data is present and otherwise generating and persisting a UUID; future authentication replaces the session helper without changing bootstrap, services or routes. The root layout resolves the User through the session helper and passes only the current User into bootstrap; supported and default Languages come from the shared manifest catalogue (`src/lib/catalogue/languages.ts`), which routes and composition may import.
- **Catalogue** (`src/lib/catalogue/`): generated metadata-only manifest (`manifest.json`) declaring the default Language and each Language's code, name and dictionary seed version, plus the shared catalogue module (`languages.ts`) that validates the manifest and exposes supported Languages, default Language and lookup by code. Composition and routes import this minimal configuration module; it depends only on domain value objects.
- **Routes** (`src/routes/`): SvelteKit pages, layouts and route-owned app configuration: browser Language preference, language scope/navigation helpers (returning only `{ language, languageCode }`), redirect helper, `AppShell.svelte` and its spec/harness. Routes pass Languages to services and never compute or pass Reader ids; no route hardcodes a default User id. Routes consume injected services via `#lib/app/context` and the catalogue module; other route code must not import adapters, TinyBase or app wiring. `src/routes/+layout.svelte` is the composition entry point: it resolves the current User through the session helper, calls `bootstrap({ user })` and provides `Services`.

Dependencies point inward: routes and app composition depend on services and ports; services depend on domain and ports; adapters implement ports; domain stays independent of frameworks and storage. The enforced import rules live in `eslint.config.js`, and `src/lib/layerBoundaries.test.ts` verifies that the layer boundaries hold. Treat those files as the source of truth for exact allowed and forbidden imports.

### Composition root and services-only injection

`src/lib/app/bootstrap.ts` (`bootstrap`) is the composition root. It takes `{ user }` resolved by the session helper in the root layout (plus optional database-name and seed-override injection for tests), derives each Language's expected seed version from its manifest entry and loads seeds lazily by Language code via `src/lib/adapters/dictionary/seed.ts`, opens the reading store via `src/lib/adapters/reading/schema.ts` without seeding Users, Languages or Readers, constructs the reader repository, reactive reading tables, lazy dictionary repository and Unit of Work through adapter/service factories, and passes `{ user, uow, dictionaries }` to `createServices` from `src/lib/services/container.ts`.

Composition exposes a `Services` object through `src/lib/app/context.ts` and `src/lib/app/ServicesProvider.svelte`. Other routes and components receive only the injected `Services` container; they must not reach for repositories, the Unit of Work, adapters or stores directly. Services are constructed for the current User and receive their collaborators through service factory functions composed by `createServices` (`createReaderService(uow, user)`, `createTextService(uow, user)`, `createWordService(uow, user)`, `createDictionaryService(dictionaries)`), so tests can supply fakes and a test User. Public service methods take a `Language`; Reader id derivation lives inside services. Adapter factories (`createReaderRepository(...)`, `createDictionaryRepository(...)`, `createLazyDictionaryRepository(...)`, `createUnitOfWork(...)`, `createTinybaseTransaction(...)`) are wired by composition, not injected into services.

### Unit of Work and repository-level writes

The Unit of Work port (`IUnitOfWork`, plus `IReaderRepository` and `IDictionaryRepository`, in `src/lib/services/ports.ts`) exposes only the `readers` repository and an `execute` transaction boundary; Dictionary is a separate read-only port. The concrete `createUnitOfWork` lives in `src/lib/services/unitOfWork.ts` over a small framework-free `TransactionCapability` (start/commit/rollback) and optional `persist` callback. It starts a transaction, runs the work callback, commits and persists only after successful work; a thrown error rolls back and skips persistence.

Adapters supply the TinyBase capability: `createTinybaseTransaction` in `src/lib/adapters/store/tinybaseTransaction.ts` wraps the reading store's `startTransaction`/`finishTransaction` behaviour, and `src/lib/adapters/reading/schema.ts` supplies the post-commit reading-store persist callback. The Unit of Work auto-commits: service commands call `uow.execute` and mutate loaded aggregates through repository-level writes (`uow.readers.save(reader)`), without manually committing. Repositories own their persistence details: `src/lib/adapters/reading/readerRepository.ts` writes reading tables in the `langonoww` store, while dictionary data lives in its own database per [ADR-0002](./0002-separate-dictionary-store.md).

### Separate read-only Dictionary port

Dictionary reads do not go through the reading Unit of Work. `IDictionaryRepository` in `src/lib/services/ports.ts` is a separate port exposing `get(language)`, lazy `ensureLoaded(language)`, `getStatus(language)` and `subscribe(listener)`, returning a `Dictionary` or `undefined`. `src/lib/adapters/dictionary/dictionaryRepository.ts` reads and caches from a per-Language Dictionary store; `src/lib/adapters/dictionary/lazyDictionaryRepository.ts` implements lazy per-Language loading and status; and `src/lib/adapters/dictionary/schema.ts` owns the seed-owned, read-only-at-runtime persistence per Language described in ADR-0002. `createServices` composes the dictionary service with this port alongside the Unit of Work, so Reader writes never touch Dictionary persistence.

### Lazy Reader creation and query/command absence

`reader.ensureReader(language)` creates and saves the current User's Reader for that Language only when it is missing, writing the needed `users` and `languages` rows with it. It is idempotent and never overwrites existing Texts, Words, statuses, Seen counts or completions. `AppShell.svelte` calls it when the Language shell mounts alongside lazy Dictionary loading. The create-Text command also ensures the Reader defensively, so direct command callers work without a prior page effect. Boot seeds no Users, Languages or Readers; the session helper supplies the current User and existing data under legacy User `'1'` remains readable through legacy adoption.

Read/query operations return `undefined` when the requested Reader, Text, Word or Dictionary does not exist (for example `getReader`, `getText`, `getWord`, `getDictionary`, `getTextCompletionSummary`), or an empty result where collections are expected (`getWords`, `lookupDictionaryEntries`). A Reader read returns `undefined` until the Reader has been ensured; callers keep their existing loading states. Callers decide how to present absence.

Command operations that require existing aggregates throw `NotFoundError` from `src/lib/services/errors.ts` with a typed `entity` (`Reader`, `Text`, `Word`) when a required entity is missing (for example `completeText`, `markWordKnown`, `markWordDifficult`, `markWordUnknown`). The thrown error leaves the Unit of Work uncommitted.

### Domain ownership of validation

Domain entities, value objects and domain helpers own validation of their inputs and invariants, using assertions from `src/lib/domain/validation.ts` and constructor/factory checks in `src/lib/domain/`. Invalid domain input fails at the domain boundary. Services orchestrate use cases and adapters translate persistence; they do not duplicate or relax domain validation. Persistence parsing handles storage shape, but business rules remain in the domain.

## Trade-offs

- More explicit layers and ports mean more wiring in `src/lib/app/bootstrap.ts`, but domain and services stay framework-free and testable with in-memory fakes.
- Services-only injection keeps UI tests simple but means new server interactions must be exposed through `Services` rather than importing an adapter directly.
- Separating the read-only Dictionary port from the Unit of Work means dictionary reads bypass reading transactions; this matches the dictionary's seed-owned lifecycle from ADR-0002 and avoids coupling unrelated persistence.
