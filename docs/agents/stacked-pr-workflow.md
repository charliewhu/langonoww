# Stacked PR Workflow

Use a stack when one change is too large to review safely, or when an upper slice depends on a lower slice that should land first. Each slice is its own branch and PR, targeting the branch directly below it, not `main`.

## Branch and PR relationships

A stack is ordered bottom to top:

```
main
└── slice-1  (PR base: main)
    └── slice-2  (PR base: slice-1)
        └── slice-3  (PR base: slice-2)
```

- Each PR's **base** is the branch below it. The bottom PR targets the repo base branch (`main`).
- Each upper branch contains all commits from the branches below it. Never base a PR on another PR's branch without also making the branch stack real.
- Keep slices small enough to review independently. Prefer slices that can be reverted on their own without breaking the slice below.

## Creating a stack

Start from the current base branch and create each slice on top of the previous one:

```sh
git switch main
git pull --ff-only
git switch -c stack/70-slice-1
# implement slice 1, commit
git push -u origin stack/70-slice-1
gh pr create --base main --head stack/70-slice-1 --title "..." --body "..."

git switch -c stack/70-slice-2
# implement slice 2, commit
git push -u origin stack/70-slice-2
gh pr create --base stack/70-slice-1 --head stack/70-slice-2 --title "..." --body "..."
```

Repeat for each upper slice, setting `--base` to the branch below it.

## Splitting an existing PR into slices

When an existing PR mixes reviewable changes, split it into slices without losing work:

1. Inventory the diff and group changes into slices ordered bottom to top. Put **reversible** slices (self-contained, independently revertable) first. Put **one-way** slices (data migrations, schema changes, API removals, anything hard to roll back) at the top, and flag the irreversibility in the PR body.
2. Create `slice-1` from the original PR's base branch. Apply only the changes for the first slice (e.g. `git checkout <old-branch> -- <paths>` or selective cherry-picks). Commit and push.
3. Create each next slice from the branch below and apply only its changes on top. Commit and push.
4. Open a PR for each slice with the correct base (see **PR body conventions**).
5. Retarget or close the original PR once the slices cover its diff. Verify the top slice's tree matches the original PR's intended tree (`git diff <original> <top-slice>` should show only intentional differences).

If part of the stack has already been reviewed, preserve review context by keeping commits in order and linking the new slices from the original PR.

## PR body conventions

Every PR in a stack should make its position and dependencies obvious. Use a short body like:

```md
Stack 2/3 — based on #101 (stack 1/3)

Depends on: #101
Next: #103

Refs #70
```

- **Stack position**: `Stack <i>/<n> — based on #<lower-pr>` (omit `— based on ...` for the bottom slice).
- **Ticket references**: include the issue this work serves, e.g. `Refs #70`, `Part of #70`.
- **Closing keywords**: use `Closes #70` / `Fixes #70` only on the PR that should close the issue when it lands — normally the final or bottom-most PR that fully delivers the ticket. Do not put closing keywords on every slice, and do not use them on slices that only partially implement the issue.
- **Dependency links**: include `Depends on: #<lower>` on upper PRs and `Next: #<upper>` on the PR below. The bottom PR needs no `Depends on`; the top PR needs no `Next`.
- Use the same stack position and links when retargeting after lower slices merge.

## Updating upper branches when a lower slice changes

When a lower slice receives review fixes or is rebased:

```sh
# Update the lower branch first (on its branch/worktree)
git switch stack/70-slice-1
# make fixes, commit, push

# Rebase each upper branch in order, bottom-up
git switch stack/70-slice-2
git rebase stack/70-slice-1
git push --force-with-lease

git switch stack/70-slice-3
git rebase stack/70-slice-2
git push --force-with-lease
```

Use `--force-with-lease`, never a bare `--force`. If a lower slice is merged and its branch deleted, rebase upper slices onto the updated base branch (`git rebase main`) or the new lower branch and retarget the PRs as below.

## Merging bottom-up

Merge one slice at a time, from the bottom of the stack upward:

1. Confirm the current bottom (or next) PR is approved and its required checks pass: `gh pr checks <pr> --watch` until all required checks are green.
2. Merge it using the repo's configured merge method (check the repo settings; use `--merge`, `--squash`, or `--rebase` accordingly), e.g. `gh pr merge <pr> --merge`.
3. Retarget the next PR to the base branch (`main`) or the new lower target, then wait for required checks again before merging:

   ```sh
   gh pr edit <next-pr> --base main
   gh pr checks <next-pr> --watch
   ```

   Retargeting changes the diff GitHub computes; never merge until checks on the retargeted PR pass.

4. Update the PR body's stack position/depends-on links if they changed, and repeat for the next slice.

Do not merge an upper PR before its lower slice has landed unless the target branch itself is being merged. Do not use admin bypass to skip required checks.

## Cleanup after landing

After all slices in the stack have merged:

```sh
# Delete merged remote branches and prune stale remote refs
git branch -r --merged origin/main | grep 'origin/stack/70-' | sed 's|origin/||' | xargs -r -n1 git push origin --delete
git fetch --prune

# Delete merged local branches (safe -d refuses unmerged branches)
git branch --merged main | grep 'stack/70-' | xargs -r git branch -d
```

Also remove any worktrees used for the stack.

**Leave unmerged branches untouched.** Do not use `git branch -D` or force-delete a branch whose PR is still open or closed without merge. Instead, report them:

```sh
git branch --no-merged main | grep 'stack/70-'
```

Include the remaining branch names (and their PR/issue links if known) in the final summary so the caller can decide what to do with them.
