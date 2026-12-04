---
name: pr-writing
description: Drafts or rewrites GitHub pull request titles and descriptions as an AS IS / TO BE record of observable behavior, for bug and security fixes, features, refactors, dependency upgrades and rollbacks, plus release review notes and reviewer-facing change summaries. Use when opening a PR, running gh pr create, summarizing a branch for reviewers, or when the user mentions "写 PR", "PR 描述", "PR body", "review notes".
---

# PR Writing

A PR description answers **what changed** and **why**. The diff already answers "how, line by line", so the description never restates it. Two tests apply to every sentence:

- Necessity: if the sentence were deleted, would the reviewer lose input for a judgment? Keep it. Would they lose only completeness? Cut it.
- Readability: can it be understood without opening a source file? If not, raise the abstraction level.

## Before writing

Collect the facts first, so that nothing in the description is guessed:

- The change: `git log --oneline <base>..HEAD` and `git diff <base>...HEAD --stat`, then the diff itself where the stat is not enough.
- The motivation: what the user stated, the linked issue, the commit bodies. When no source states why the change was made, ask; an inferred motivation reads as fact to the reviewer.
- The house conventions: a PR template (`.github/pull_request_template.md`) overrides the skeleton below, and the author's past PRs set the body language (see Body language).

## Register

Formal, objective, declarative: a technical record, not a conversation. This applies to titles, bodies and review notes in every language.

- No conversational tone or warmth: drop "just", "simply", "basically", "pretty much", "we'll", "you can now…". In Chinese bodies, write 书面语: 「……与世界地图上的对应地点同步」, not 「……都从世界地图带过来」; 「根据鼠标停留位置显示对应要素的详细信息」, not 「鼠标停在上面就显示指着的是什么」.
- No coined abbreviations or compressed shorthand (「纯地形晕渲」 → 「仅含地形晕渲的底图」). Established domain terms are fine.
- No incidental facts unrelated to the change (runtime environment, "no backend needed", tooling trivia).

## Title

`<type>(<scope>): <subject>`, in English even when the body is Chinese. The full rules are in the `commit-writing` skill. Two rules are specific to PRs:

- The title alone lets a reviewer decide whether to open the PR: `update auth` fails, `fix(auth): race condition in token refresh under concurrent login` passes.
- Neither the title nor the branch name carries provenance: `feat/billing-record-edits`, not `codex/...` or `[agent] ...`.

## Body language

Match the author's past PRs in this repository (`gh pr list --author @me --state all --limit 10`); failing that, recently merged PRs; failing that, English. Commands, paths and API names stay verbatim in any language.

## Body structure

```markdown
## AS IS

- <current behavior / missing capability>
- <trigger or business impact, only when the diff can't show it>

## TO BE

- <behavior after the change>
- <blast radius / compatibility / migration, only when the reviewer judges risk by it>
```

Two sections. The only additions are "Introduced by" on fix PRs and a before/after comparison on PRs that change what users see (see Screenshots). Background, Motivation, Implementation, Validation and Future Work sections appear only when the user or a template asks for them.

- 1–3 bullets per section, one fact each. AS IS describes the current state only; solutions belong in TO BE.
- A validation section is added only when requested, mandated by a template, or when the result gates the release.
- Cut filler words, never concrete facts. A specific long bullet beats an abstract short one.
- Verbs match the diff: replacing an old approach is "replace", not "add". Renames and boundary cleanups are noted as companions of the replacement.
- If the diff is unusually large, say why (for example, the old naming had leaked into the database, workers, API and SDK).
- Motivation comes from facts the user stated, never from speculation.
- The production process (tools, iteration count, AI involvement) is left out unless it is itself what the PR changes.

## Abstraction level

**The default reader opens no source file.** Bullets state externally observable facts: in what scenario, who sees what.

- Verdict level ("improved token refresh logic") is too high: a conclusion without behavior.
- Behavior level ("concurrent logins mint multiple valid tokens; replaced ones stay usable for 5 min") is right.
- Mechanism level ("added a `SETNX` lock in `refresh.ts`") is too low: it requires reading code.

Test: cover the diff and open no file. Does the bullet still hold and still read? Under this test, database object names, constraint names, migration IDs, internal error codes and exception names are implementation details just like file and function names, and they are the ones most often missed. Write them only when the reviewer has to act on them (run a migration by hand, audit live data), with one line on what they mean. Contracts are fine: user-visible endpoints, command names, config keys. Mechanism gets one sentence, and only when it changes the risk picture.

- "improved error handling" → "sync now retries 3 times then fails loudly when the remote resource is gone, instead of silently skipping"
- "improved query performance" → "search drops from ~2s to ~200ms at 100k records"
- "changed `uq_x_y` to `DEFERRABLE INITIALLY DEFERRED`" → "term uniqueness is now checked at save time; transient duplicates while editing no longer count as conflicts"

## Introduced by (required on fix PRs)

`fix`, `revert` and security PRs name the change that broke the behavior, because it determines which released versions are affected, whether a backport is needed, and whether bad data remains. It is its own section after TO BE and before the issue references, since it is a provenance conclusion rather than current state:

```markdown
## Introduced by

- <short-sha> (#PR, YYYY-MM-DD) <what it did>; since then <which scenario breaks>.
```

The sha and PR number are required identifiers and exempt from the no-code-references rule; the bullet itself stays at behavior level. Dormancy time and the reason it went unseen (narrow trigger path, no test coverage) are optional additions.

Locating the change:

- `git log -S '<code fragment>' --all` finds where a piece of logic first appeared. It survives reformatting and moves, which `git blame` does not.
- `git log --diff-filter=A -- <path>` finds the first addition of a file (a migration, a config). Leave out `--follow`: rename tracking bleeds into unrelated history.
- When the behavior reproduces but the change cannot be located by reading, use `git bisect`.

Two traps:

- Introduction is not manifestation. Defects are often a combination: one side is harmless for months until another change alters a schema, a default or the timing. Name both commits and say it is the combination. A commit that only renames or moves files is not the source, even when the error message shows the name it introduced.
- If the change cannot be located, write "could not locate the introducing commit". A plausible stand-in misleads the backport scope.

## Screenshots (visible UI changes)

A PR that changes layout, styling or on-screen wording carries a before/after comparison after TO BE. The reviewer judges the change from the images, so each pair has to isolate the change:

- Same data, same account, same steps and same viewport for both shots. Capture "before" from the base branch (or with the changed files checked out from it) and "after" from the PR head.
- Crop to the region that changed (an element screenshot, not the whole window) and pick the screen where the difference is largest.
- Wait for a settled state. A blank thumbnail, spinner or half-loaded list in one shot and not the other reads as part of the change; retake instead of explaining it.
- No real names, emails or client material: sign in with a neutral test account (media previews may burn the viewer's address into the image) and use seed or fictional data.
- Quantize flat UI captures to 256 colors; lossless PNGs cost about 3× for no visible gain.

Lay the pairs out as a table, one row per screen:

```markdown
## Comparison

| | Before | After |
|---|---|---|
| <screen / state> | ![before](<url>) | ![after](<url>) |
```

Host the images outside the feature branch so they never enter the merged history: drag them into the PR on github.com, or, from the CLI, commit them to a dedicated orphan branch (for example `pr-assets`, one directory per PR) and link by commit SHA — `https://github.com/<owner>/<repo>/blob/<sha>/<path>?raw=true` — so later pushes to that branch never change a published PR. In a private repository these links render only for viewers with access, which is the intended audience.

## Linked issues

References go at the end of the body, one list item each. GitHub expands `#123` to its title only in a list item, not inline; the same holds for cross-repository `owner/repo#123` and external trackers (Linear, JIRA, Sentry).

```markdown
- resolves #123
- refs JIRA-4567
```

`resolves`, `fixes` and `closes` close the issue on merge, so they belong only to the PR that fully solves it; partial progress and pending follow-ups use `refs`. One reference per item, or the title preview is lost.

## Variants

The skeleton stays; the content differs.

- Feature: the missing capability and the current workaround → the shape, entry point and usage.
- Refactor: observable costs of the current structure (duplication, coupling, untestable boundaries) → how the new structure removes them.
- Dependency upgrade: concrete problems of the old version (CVE, deprecated API, known bug) → changed interfaces and the callers that had to adapt.
- Rollback: what broke, when, and how it was found → the version reverted to and the follow-up fixes still needed.

A diff readable in 5 seconds (typo, lockfile, one config value, pure style) gets one sentence and no skeleton.

## Example

> **Title**: `fix(auth): race condition in session-token refresh under concurrent login`
>
> ## AS IS
>
> - Concurrent logins each trigger a refresh and each mint their own token.
> - Replaced tokens stay valid for 5 minutes — a session-hijack window.
>
> ## TO BE
>
> - Concurrent refreshes converge on one valid token; later requests reuse it.
> - Old tokens are invalidated immediately; no residual window.
>
> ## Introduced by
>
> - `3f9c1ab` (#712, 2025-03-05) moved refresh from a single point to per-request minting; since then concurrent logins produce multiple valid tokens. Dormant 4 months: only same-second logins trigger it, no test coverage.
>
> - resolves #842
> - refs SEC-431
