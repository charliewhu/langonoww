# Hexagonal architecture layers and service boundaries

_Status: accepted._

## Context

Langonoww has domain rules for Readers, Texts, Words and Dictionaries, persistence in TinyBase, and a SvelteKit UI. Without explicit layer boundaries and injection seams, UI code reaches into storage, services duplicate domain validation, and tests need real persistence. The architecture keeps domain behaviour independent of frameworks and storage, and makes every dependency replaceable at the composition root.

## Decision

### Layer model and dependency direction

Production code is organised into these layers under `src/lib/`:

- **Domain** (`src/lib/domain/`): Reader, Text, Word, Dictionary, Language and validation rules. It depends only on domain code and utilities, with no frameworks or storage.
- **Services** (`src/lib/services/`): application use cases over domain objects. Services depend on domain code, service ports (`src/lib/services/ports.ts`), errors (`src/lib/services/errors.ts`) and read models (`src/lib/services/readModels.ts`). They know nothing about adapters, composition, Svelte or TinyBase.
- **Adapters** (`src/lib/adapters/`): TinyBase repositories, stores and the Unit of Work implementing the ports. Adapters depend on domain code and service ports, never on the services container, composition, app or UI.
- **Composition** (`src/lib/composition/`): the composition root and Svelte context provider. It is the only production layer that wires adapters, services, defaults and app configuration together.
- **App, routes and routing** (`src/lib/app/`, `src/routes/`, `src/lib/routing/`): UI and navigation. They consume injected services and never import adapters, TinyBase, composition internals or test helpers.
- **Dictionary support** (`src/lib/dictionary/`): seed generation, conversion and loading helpers that depend only on domain code, Node builtins and dictionary internals.
- **Library barrel** (`src/lib/index.ts`): re-exports domain, services and dictionary support only.

Dependencies point inward: UI and composition depend on services and ports; services depend on domain and ports; adapters implement ports and depend on domain; domain depends on nothing. The enforced import rules live in `eslint.config.js`, and `src/lib/layerBoundaries.test.ts` verifies that each layer's boundaries hold. Treat those files as the source of truth for exact allowed and forbidden imports.

### Composition root and services-only injection

`src/lib/composition/bootstrap.ts` (`bootstrap`) is the composition root. It opens persisted stores via `src/lib/adapters/db.ts` (`openPersistedStore`), constructs the reading and dictionary repositories and the Unit of Work, and passes them to `createServices` from `src/lib/services/container.ts`. App-specific defaults and dictionary seed configuration come from `src/lib/composition/defaults.ts`.

Composition exposes a `Services` object through `src/lib/composition/context.ts` and `src/lib/composition/ServicesProvider.svelte`. Routes, components and app code receive only the injected `Services` container; they must not reach for repositories, the Unit of Work, adapters or stores directly. Services receive their collaborators through constructor-style factory functions (`createReaderService(uow)`, `createDictionaryService(dictionaries)`, `createUow(...)`) so tests can supply fakes.

### Unit of Work and repository-level writes

The Unit of Work port (`IUnitOfWork` in `src/lib/services/ports.ts`) supplies repositories and an `execute` transaction boundary. Its adapter (`src/lib/adapters/uow.ts`) starts a reading-store transaction, runs the work callback, finishes the transaction and persists only after successful work; a thrown error rolls the transaction back and skips persistence.

The Unit of Work auto-commits: service commands call `uow.execute` and mutate loaded aggregates through repository-level writes (`uow.readers.save(reader)`), without manually committing. Repositories own their persistence details: `src/lib/adapters/repository.ts` writes reading tables in the `langonoww` store, while dictionary data lives in its own database per [ADR-0002](./0002-separate-dictionary-store.md).

### Separate read-only Dictionary port

Dictionary reads do not go through the reading Unit of Work. `IDictionaryRepository` in `src/lib/services/ports.ts` is a separate port with only `get(language)`, returning a `Dictionary` or `undefined`. `src/lib/adapters/dictionaryRepository.ts` reads and caches from the separate Dictionary store, and `src/lib/adapters/dictionaryStore.ts` owns the seed-owned, read-only-at-runtime persistence described in ADR-0002. `createServices` composes the dictionary service with this port alongside the Unit of Work, so Reader writes never touch Dictionary persistence.

### Queries return `undefined`; commands throw typed not-found errors

Read/query operations return `undefined` when the requested Reader, Text, Word or Dictionary does not exist (for example `getReader`, `getText`, `getWord`, `getDictionary`, `getTextCompletionSummary`), or an empty result where collections are expected (`getWords`, `lookupDictionaryEntries`). Callers decide how to present absence.

Command operations that require existing aggregates throw `NotFoundError` from `src/lib/services/errors.ts` with a typed `entity` (`Reader`, `Text`, `Word`) when a required entity is missing (for example `completeText`, `createText`, `markWordKnown`, `markWordDifficult`, `markWordUnknown`). The thrown error leaves the Unit of Work uncommitted.

### Domain ownership of validation

Domain entities, value objects and domain helpers own validation of their inputs and invariants, using assertions from `src/lib/domain/validation.ts` and constructor/factory checks in `src/lib/domain/`. Invalid domain input fails at the domain boundary. Services orchestrate use cases and adapters translate persistence; they do not duplicate or relax domain validation. Persistence parsing handles storage shape, but business rules remain in the domain.

## Trade-offs

- More explicit layers and ports mean more wiring in `src/lib/composition/bootstrap.ts`, but domain and services stay framework-free and testable with in-memory fakes.
- Services-only injection keeps UI tests simple but means new server interactions must be exposed through `Services` rather than importing an adapter directly.
- Separating the read-only Dictionary port from the Unit of Work means dictionary reads bypass reading transactions; this matches the dictionary's seed-owned lifecycle from ADR-0002 and avoids coupling unrelated persistence.
- Query `undefined` vs command `NotFoundError` requires callers to distinguish reads from writes, but makes absence explicit for reads and failures explicit for commands.
- Domain-only validation can duplicate some storage-shape checks in adapters, but guarantees rules hold regardless of persistence implementation.
