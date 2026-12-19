# Stacked PR Workflow

Use a stack when one change is too large to review safely, or when an upper slice depends on a lower slice that should land first. Each slice is its own branch and PR, targeting the branch directly below it, not `main`.

See [Issue tracker](./issue-tracker.md) for issue conventions and [Worktree Bootstrap](./worktree-bootstrap.md) for setting up a fresh worktree before running project commands.

## Branch and PR relationships

A stack is ordered bottom to top:

```
main
└── stack/70-slice-1  (PR base: main)
    └── stack/70-slice-2  (PR base: stack/70-slice-1)
        └── stack/70-slice-3  (PR base: stack/70-slice-2)
```

- Each PR's **base** is the branch below it. The bottom PR targets the repo base branch (`main`).
- Each upper branch contains all commits from the branches below it. Only base a PR on another branch when the head branch actually contains that branch's commits: a PR base is a git branch, not a PR.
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
2. Create `stack/70-slice-1` from the original PR's base branch. Apply only the changes for the first slice (e.g. `git checkout <old-branch> -- <paths>` or selective cherry-picks). Commit and push.
3. Create each next slice from the branch below and apply only its changes on top. Commit and push.
4. Open a PR for each slice with the correct base (see **PR body conventions**).
5. Retarget or close the original PR once the slices cover its diff. Verify the top slice's tree matches the original PR's intended tree (`git diff <original-branch> stack/70-slice-3` should show only intentional differences).

If part of the stack has already been reviewed, preserve review context by keeping commits in order and linking the new slices from the original PR.

## PR body conventions

Every PR in a stack should make its position and dependencies obvious. Use a short body like this on a lower slice:

```md
Stack 2/3 — based on #101

Depends on: #101
Next: #103

Refs #70
```

- **Stack position**: `Stack <i>/<n> — based on #<lower-pr>` (omit `— based on ...` for the bottom slice).
- **Ticket references**: include the issue this work serves, e.g. `Refs #70`, `Part of #70`.
- **Closing keywords**: only the final (top, last-to-land) slice that completes the issue uses `Closes #70` / `Fixes #70` / `Resolves #70`, once the whole stack lands. A closing keyword closes the issue as soon as that PR merges, so lower slices — which are partial and merge earlier — must use `Refs #70` or `Part of #70`, not a closing keyword.
- **Dependency links**: include `Depends on: #<lower>` on upper PRs and `Next: #<upper>` on the PR below. The bottom PR needs no `Depends on`; the top PR needs no `Next`.
- Use the same stack position and links when retargeting after lower slices merge.

## Updating upper branches when a lower slice changes

When a lower slice receives review fixes or is rebased before it lands, update it first, then rebase each upper branch in order, bottom-up:

```sh
# Update stack/70-slice-1 (make fixes, commit, push), then:
git switch stack/70-slice-2
git rebase stack/70-slice-1
git push --force-with-lease

git switch stack/70-slice-3
git rebase stack/70-slice-2
git push --force-with-lease
```

After a lower slice lands, fetch/prune and update the next slice:

- **Lower merged with a merge commit** (its commits remain in `main`'s history): plain `git rebase main` works, because only the upper slice's commits are replayed.
- **Lower merged by squash or rebase** (its original commits are not ancestors of `main`): plain `git rebase main` would try to replay the lower slice too. Record the lower branch's old tip before deleting it, then replay only the upper commits with `git rebase --onto <new-base> <old-lower-tip> <upper-branch>`:

  ```sh
  git fetch --prune
  git switch stack/70-slice-2
  git rebase --onto main <old-slice-1-tip> stack/70-slice-2
  git push --force-with-lease
  gh pr edit <slice-2-pr> --base main
  ```

For the next upper slice, use the rebased lower branch as both the new base and the replay boundary: `git rebase --onto stack/70-slice-2 <old-slice-2-tip> stack/70-slice-3`.

Use `--force-with-lease`, never a bare `--force`.

## Merging bottom-up

Merge one slice at a time, from the bottom of the stack upward:

1. Confirm the current bottom (or next) PR is approved and its required checks pass: `gh pr checks <pr> --watch` until all required checks are green.
2. Merge it using the repo's configured merge method (check the repo settings; use `--merge`, `--squash`, or `--rebase` accordingly), e.g. `gh pr merge <pr> --merge`.
3. Retarget the next PR to `main` (its new base), then wait for required checks again before merging:

   ```sh
   gh pr edit <next-pr> --base main
   gh pr checks <next-pr> --watch
   ```

   Retargeting changes the diff GitHub computes; never merge until checks on the retargeted PR pass.

4. Renumber the PR body's stack position (`Stack 2/3` becomes `Stack 1/2`), update depends-on/next links if they changed, and repeat for the next slice.

Each slice merges only after the slice below it has landed and its own checks pass against its new base. Never merge an upper PR while its lower PR is still open, and never use `--admin` to bypass required checks.

## Cleanup after landing

Remove any worktrees used for the stack first (`git worktree remove <path>`), switch to `main`, and fetch/prune **before** deciding which branches are merged. Delete only branches whose PR GitHub reports as merged; this handles squash and rebase merges, where the branch tip is not a git ancestor of `main`, and works for a partially landed stack too.

```sh
git switch main
git fetch --prune

# Branches whose PR GitHub reports as merged (merge, squash, or rebase).
merged=$(gh pr list --state merged --limit 1000 \
  --json headRefName --jq '.[].headRefName | select(startswith("stack/70-"))')

# Delete merged remote and local branches using refs (no `*`/`+` markers).
printf '%s\n' "$merged" | while IFS= read -r branch; do
  [ -n "$branch" ] || continue
  if git show-ref --verify --quiet "refs/remotes/origin/$branch"; then
    git push origin --delete "$branch"
  fi
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git branch -D "$branch"
  fi
done

git fetch --prune

# Report every remaining stack branch untouched (open or closed-unmerged PRs).
git for-each-ref --format='%(refname)' refs/heads/stack/70- refs/remotes/origin/stack/70- |
while IFS= read -r ref; do
  case "$ref" in
    refs/heads/*) echo "unmerged local branch: ${ref#refs/heads/}" ;;
    refs/remotes/origin/*) echo "unmerged remote branch: ${ref#refs/remotes/origin/}" ;;
  esac
done
```

**Leave unmerged branches untouched.** Never use `git branch -D` or force-delete a branch whose PR is still open or closed without merge. `git branch -D` above is only for branches GitHub has already confirmed merged. Include remaining branch names (and their PR/issue links if known) in the final summary so the caller can decide what to do with them.
