## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues at charliewhu/langonoww. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical labels: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at repo root and ADRs in `docs/adr/`. See `docs/agents/domain.md`.

### Architecture

Before changing layers, services, adapters, or composition, read `docs/adr/0003-hexagonal-architecture.md`; for the folder map and query/command traces, see `docs/architecture.md`. Layer boundary rules are enforced in `eslint.config.js` and verified by `src/lib/__tests__/layerBoundaries.test.ts`.

### TinyBase

Before changing TinyBase adapters, repos, persistence, or IndexedDB tests, read `docs/tinybase.md`.

### Coding rules

Follow `.cursor/rules/*.mdc` for project coding, Svelte, Tailwind CSS and testing standards.

### Worktree bootstrap

Fresh worktrees need dependencies linked or installed before running project commands. See `docs/agents/worktree-bootstrap.md`.
