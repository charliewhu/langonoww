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
      ports.ts                    # IUnitOfWork, IReaderRepository, IDictionaryRepository, status type
      unitOfWork.ts               # transaction capability contract + concrete createUnitOfWork
      container.ts                # createServices({ user, uow, dictionaries }) + Services type
      reader.ts                   # Reader queries and idempotent ensureReader
      text.ts                     # Text queries/commands, defensive Reader ensure + unfamiliar stats & completion summary
      word.ts                     # Word queries/status commands
      dictionary.ts               # Dictionary lookups, lazy load status + subscription
      errors.ts                   # NotFoundError
      index.ts                    # services public surface
    adapters/                     # framework/storage implementations of service ports
      store/
        connection.ts             # TinyBase + IndexedDB persisted store connection
        parseStringArray.ts       # persisted JSON string-array parsing
        tinybaseTransaction.ts    # TinyBase transaction capability for the Unit of Work
      reading/
        schema.ts                 # reading store tables, defaults seeding, open
        readerRepository.ts       # IReaderRepository over TinyBase reading tables
        reactiveTables.ts         # Svelte-reactive reading table bridge
      dictionary/
        schema.ts                 # per-Language dictionary tables, seeding, open
        dictionaryRepository.ts   # IDictionaryRepository over one dictionary store
        lazyDictionaryRepository.ts # per-Language lazy loading/status/subscription
        conversion.ts             # Wiktionary TSV -> Dictionary seed conversion + pinned source metadata
        seed.ts                   # generic /dictionaries/<code>.seed lazy loader
    app/                          # composition root only
      bootstrap.ts                # wires adapters, repositories, UoW, services; no default seeding
      session.ts                  # resolves current User from localStorage (legacy adoption or UUID)
      context.ts                  # Svelte context getServices/setServices
      ServicesProvider.svelte     # provides injected Services to the route tree
    test-utils/                   # shared test runtime, fixtures and indexedDb helpers
```

Deleted concepts: no `src/lib/composition/`, no `src/lib/routing/`, no `src/lib/adapters/db.ts` barrel, no empty `src/lib/index.ts`, no defaults module, no hardcoded default User in routes. The generated manifest in `src/lib/catalogue/` owns supported Languages, default Language and seed versions. The session helper (`src/lib/app/session.ts`) owns the current User id source (`localStorage` key `langonoww.user`): it adopts legacy User `'1'` only when existing local reading data is present and otherwise generates and persists a UUID. The root layout resolves the User through the session helper and passes only `{ user }` to bootstrap; routes own browser preference and shell.

## Query trace: render the Texts list for Spanish

1. **Composition entry** — `src/routes/+layout.svelte` awaits `session.resolveCurrentUser()` (`src/lib/app/session.ts`) and passes the resolved User to `bootstrap({ user })` from `src/lib/app/bootstrap.ts`. The session helper reads `localStorage` key `langonoww.user`; when absent it checks for existing local reading data in the reading store, adopting legacy User `'1'` only if present, otherwise generating and persisting a UUID. Bootstrap reads supported Languages and their manifest seed versions from `src/lib/catalogue/languages.ts`, opens only the reading store via `adapters/reading/schema.ts` without seeding Users, Languages or Readers, creates `createReaderRepository` with `createReactiveReadingTables`, creates the lazy dictionary repository (loading each Language's `/dictionaries/<code>.seed` through `adapters/dictionary/seed.ts` when stale or missing) and Unit of Work, and exposes `Services` through `app/ServicesProvider.svelte` + `app/context.ts`.
2. **Route asks injected services** — `src/routes/[lang]/texts/+page.svelte` calls `context.getServices()`, derives `{ language, languageCode }` from `src/routes/languageScope.ts`, and reads `services.reader.getReader(scope.language)` and `services.getTextUnfamiliarStats(text)`.
3. **Service** — services are constructed for the current User and derive the Reader id internally with `domain.readerIdFor`; `src/lib/services/reader.ts` calls `uow.readers.get(readerId)` for the Language, and `getTextUnfamiliarStats` lives in `src/lib/services/text.ts`.
4. **Port to adapter** — `IReaderRepository` (`services/ports.ts`) is implemented by the private class behind `createReaderRepository` (`adapters/reading/readerRepository.ts`). It reads the tables callback supplied by `createReactiveReadingTables` (`adapters/reading/reactiveTables.ts`), reconstituting `domain.Reader`, `Text`, `TextWord` and `Word` through `src/lib/domain/reader.ts`.
5. **Storage** — `reactiveTables.ts` subscribes to TinyBase table listeners over the reading store (`reading/schema.ts`). Svelte consumers re-render when committed rows change. Reader creation/save writes the needed `users` and `languages` rows as well as the Reader so existing data remains readable without boot seeding.
6. **Dictionary read and Reader ensure (separate paths)** — `AppShell.svelte` calls `services.dictionary.ensureLoaded(scope.language)` and `services.reader.ensureReader(scope.language)`. `src/lib/services/dictionary.ts` delegates through `IDictionaryRepository` to `createLazyDictionaryRepository`; it opens only `langonoww-dictionary-<code>` through `adapters/dictionary/schema.ts` (fetching/seeding only when stale or missing), then wraps it with `createDictionaryRepository` (`adapters/dictionary/dictionaryRepository.ts`) to read and cache a `domain.Dictionary`. Reader queries never persist Dictionary stores. `ensureReader` is idempotent: it creates and saves the current User's Reader for that Language only when missing, leaving existing Texts, Words, statuses, Seen counts and completions untouched.

## Command trace: mark a Word Known

1. **UI action** — a Word button in `src/routes/[lang]/texts/[id]/+page.svelte` calls `services.word.markWordKnown(language, wordId)`; the service derives the Reader id from the current User and Language.
2. **Service** — `src/lib/services/word.ts` runs the command inside `uow.execute(async (uow) => { ... })` obtained from `createUnitOfWork` (`src/lib/services/unitOfWork.ts`).
3. **Begin transaction** — `createUnitOfWork` calls `transaction.start()` on the `TransactionCapability` supplied by bootstrap from `createTinybaseTransaction(store)` (`src/lib/adapters/store/tinybaseTransaction.ts`), which starts a reading-store TinyBase transaction. Services never import TinyBase.
4. **Load aggregate** — the work callback uses `getRequiredReader` (`services/reader.ts`) and `uow.readers.get`, hitting `createReaderRepository` again; missing Reader/Word throws typed `NotFoundError` from `services/errors.ts`.
5. **Domain mutation** — `Word.markAsKnown()` in `src/lib/domain/reader.ts` updates status and Seen count according to domain rules.
6. **Repository save** — `uow.readers.save(currentReader)` writes normalized rows (`users`, `languages`, `readers`, `texts`, `text_words`, `words`) through the same reading repository; `text_words` and all persisted names are unchanged.
7. **Commit and persist** — when the callback resolves, `createUnitOfWork` calls `transaction.commit()` (`finishTransaction`), then awaits the reading-store `persist()` once. On a thrown error it calls `transaction.rollback()` (TinyBase rollback transaction) and skips persistence. Dictionary databases are never touched on this path.
