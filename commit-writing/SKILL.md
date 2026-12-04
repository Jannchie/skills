---
name: commit-writing
description: Writes Conventional Commits messages that record the intent a diff cannot show, and splits a working tree into commits that can each be reviewed and reverted alone. Use when creating a git commit, writing or rewording a commit message, deciding how to split or squash changes, or when the user says "写 commit", "commit message", "提交信息", "提交规范".
---

# Commit Writing

A commit message records the intent the diff cannot show. Its readers are people tracing "why did this line change" through `git log` and `git blame`, and tools that derive changelogs and semver bumps from the type. Restating the diff serves neither of them.

## Before writing

Read what is actually being committed (`git diff --staged`; `git status` and `git diff` when nothing is staged yet) and the recent history (`git log --oneline -15`) so the message reuses the scopes this repository already has. Decide whether the change is one commit or several before writing any message — see Split or squash.

## Format

Follow [Conventional Commits](https://www.conventionalcommits.org/). Types, `!` and `BREAKING CHANGE` work as the spec says and are not repeated here. Two conventions go beyond the spec:

- Write in English, even on a Chinese-speaking team. The types are English, and CI and changelog tooling expect the rest to match.
- Prefer a scope: the affected module or package (the package name in a monorepo). Leave it out when the change spans unrelated modules; a forced scope misleads more than a missing one.

## Subject

- Imperative verb first (`add`, not `added`), lowercase, no trailing period, at most 70 characters including type and scope.
- State what changed and leave the why to the body. The subject has to stand alone in `git log --oneline`.
- Leave out anything that carries no information about the change: `fixed bug`, `update auth`, `WIP`, a restatement of the diff, emoji, adjectives ("major improvement"), tooling metadata ("AI-assisted").

Good subjects name the behavior and where it occurs:

```text
fix(auth): race condition in token refresh under concurrent login
refactor(db): extract connection pool from request middleware
```

## Body

Most commits need no body. Add one — after a blank line, wrapped at 72 characters — only for what the diff cannot show:

- Why the more obvious alternative was not taken.
- The exact trigger of the bug: the race, the specific input, the permission boundary.
- Issue references (`Refs: #123`, `Fixes: SEC-431`) and measured numbers (`reduces p95 from 800ms to 120ms`).

A body longer than the diff is restating code. Cut everything the diff already proves.

## Split or squash

Each commit is a unit that can be reviewed and reverted on its own:

- Unrelated concerns in one working tree (refactor + feature + bug fix) become separate commits. Stage them apart with `git add -p`; if they are already committed together, `git reset HEAD~` first.
- A chain of small steps serving one intent (rename, update imports, fix types) becomes one commit.
- Every commit leaves the repository compiling and CI green, because a revert or a bisect can land on any of them.
