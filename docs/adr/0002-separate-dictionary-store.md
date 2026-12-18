# Separate Dictionary store and lazy dictionary seeding

Supersedes the dictionary-persistence portion of [ADR-0001](./0001-language-aware-readers-and-dictionary.md).

## Context

The Spanish Dictionary is a large, seed-owned, read-only-at-runtime dataset, while a Reader's Texts, Words and completion state are small and mutated on every Word click. Persisting both in the `langonoww` TinyBase store meant every Reader commit rewrote the multi-megabyte Dictionary, and boot had to load the seed artifact even when the persisted Dictionary was already current. TinyBase stores one table per key in a single IndexedDB database, so separating the data requires a separate store and database rather than another table in `langonoww`.

## Decision

- Dictionary tables (`dictionaries`, `dictionary_entries`) live in their own TinyBase store persisted to IndexedDB database `langonoww-dictionary`. The reading store keeps reading tables plus the persisted `languages` table in `langonoww`.
- The reading store schema no longer contains dictionary tables. On boot the reading store loads with its reading schema, migrates legacy data, and saves only reading tables; saving through the TinyBase persister removes stale `dictionaries` and `dictionary_entries` keys left in existing `langonoww` databases without touching reading data.
- The Dictionary store uses manual `load()`/`save()` rather than auto-persisting. Boot loads it once, seeds only when the stored `dictionaries` row is missing or its seed version differs, and saves once only after seeding. Up-to-date boots neither rewrite the Dictionary nor trigger writes to `langonoww-dictionary`; Reader commits persist through the reading store only. A seed-version change replaces seed-owned dictionary rows and refreshes the repository cache while leaving reading data untouched.
- Repositories own their stores directly: the reading repository reads from reactive reading tables and writes to the reading store, while the dictionary repository reads and caches from the Dictionary store. The Unit of Work supplies the reading store transaction boundary and persist callback, and the composition root wires the stores and repositories together.
- Boot compares the stored Dictionary version against a statically available seed version constant, then dynamically imports the Spanish seed payload only after the version check fails, so returning Readers do not download or parse the Dictionary artifact when their stored seed is current.

## Trade-offs

- Two IndexedDB databases instead of one add a second open and version check at boot, but keep Reader writes small and avoid coupling the Dictionary's seed lifecycle to reading persistence.
- Manual Dictionary persistence means dictionary changes must go through an explicit save after reseeding; this is intentional because the Dictionary is seed-owned and otherwise immutable at runtime, and it avoids rewriting the whole Dictionary on boot.
- Up-to-date boots still open and read the Dictionary database to hydrate the in-memory store; lazy, on-demand dictionary reads are out of scope. Avoiding the seed download/parse is handled by the dynamic seed import, while the stored Dictionary tables remain the source of truth.
- Stale dictionary rows in existing `langonoww` databases are removed by the next reading save; until that save runs they are inert because the reading schema cannot see them.
