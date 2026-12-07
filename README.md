# Skills

Personal collection of agent skills in the [Agent Skills](https://agentskills.io/specification) format, usable from Claude Code, Codex and other agents that load `SKILL.md`.

## Included Skills

- [`commit-writing`](commit-writing/SKILL.md)
  Writes Conventional Commits messages that record the intent a diff cannot show: a tight subject, a body only when needed, and guidance for splitting a working tree into commits that can each be reviewed and reverted alone.

- [`demo-recording`](demo-recording/SKILL.md)
  Records an operation demo of a web app as a 60fps mp4 with Playwright: a smoothly moving arrow cursor, one caption per scene, a spotlight that dims everything but one element, optional zoom that follows clicks, and an optional backdrop frame. Bundles a recorder library and a scene script template.

- [`pr-writing`](pr-writing/SKILL.md)
  Drafts or rewrites GitHub PR titles and descriptions as an AS IS / TO BE record of observable behavior, with an "Introduced by" section on fixes, before/after screenshots for visible UI changes, and variants for features, refactors, dependency upgrades and rollbacks.

- [`readme-writing`](readme-writing/SKILL.md)
  Writes or rewrites a project README for a visitor who decides in ten seconds: identity, the reason to choose the project and a minimal runnable example first; API dumps, marketing language and decoration moved out.

- [`rl-design-principles`](rl-design-principles/SKILL.md)
  Designs, reviews and debugs RL and imitation-learning training for game agents and simulation competitions. Starts with route selection (rules or search, replay BC, BC plus RL, from-scratch self-play), then eight principles (environment, action space, observation, model, reward, opponents, replay data, evaluation), with references on imitation, training stability, evaluation, algorithms beyond PPO, and champion case studies from Kaggle simulation competitions.

## Conventions

Each skill is a directory named after the skill, holding a `SKILL.md` whose frontmatter carries only `name` and `description`; longer material sits in `references/` and executable helpers in `scripts/`, both one level below `SKILL.md`. Skills are written in English, with Chinese trigger phrases kept in the description where users are likely to say them.

`examples/` is not a skill. `examples/demo-recording/` holds the mock UI and scene script behind the `demo-recording` showcase video; `node examples/demo-recording/showcase.cjs zh` (or `ja`, `en`) records it into `examples/demo-recording/out/`.
