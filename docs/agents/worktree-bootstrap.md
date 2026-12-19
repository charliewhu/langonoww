# Worktree Bootstrap

A fresh git worktree starts without `node_modules`. Set up dependencies in the worktree before running `pnpm check`, `pnpm format`, `pnpm lint`, `pnpm test`, or the development server. For multi-PR work, see [Stacked PR Workflow](./stacked-pr-workflow.md).

## Option 1: symlink `node_modules` from the main worktree

From the worktree root, link the existing dependencies:

```sh
ln -s <path-to-main-worktree>/node_modules node_modules
```

For sibling worktrees, the relative form is:

```sh
ln -s ../langonoww/node_modules node_modules
```

Do not commit the symlink; `node_modules` is gitignored.

## Option 2: install dependencies

If the main worktree is unavailable or dependencies differ, run:

```sh
pnpm install
```

## Untracked files

Vitest may create `.vitest/` (browser test attachments and cache). It is gitignored — never add, commit, or force-add it.
