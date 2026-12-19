# Worktree Bootstrap

A fresh git worktree starts without `node_modules`. Set up dependencies in the worktree before running `pnpm check`, `pnpm format`, `pnpm lint`, `pnpm test`, or the development server. The commands below work for any worktree location, including paths outside the repository directory. For multi-PR work, see [Stacked PR Workflow](./stacked-pr-workflow.md).

## Option 1: symlink `node_modules` from the main worktree

From the worktree root, locate the main worktree and link its dependencies:

```sh
main_root="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
ln -s "$main_root/node_modules" node_modules
```

`--git-common-dir` resolves to the main worktree's `.git` directory even when the current worktree lives outside the repository tree, so the absolute symlink works from any location. Do not commit the symlink; `node_modules` is gitignored.

## Option 2: install dependencies

If the main worktree is unavailable or dependencies differ, run:

```sh
pnpm install
```

## Untracked files

Vitest may create `.vitest/` (browser test attachments and cache). It is gitignored — never add, commit, or force-add it.
