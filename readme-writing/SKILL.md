---
name: readme-writing
description: Writes or rewrites a project README for a visitor who decides in ten seconds whether to keep reading. Puts identity, the reason to choose the project and a minimal runnable example first, and moves API dumps, marketing language and decoration out. Use when the user asks to write, rewrite, shorten or review a README, wants one generated from existing code or notes, or mentions "写 README", "README 写作", "项目说明".
---

# README Writing

The reader is a visitor deciding within ten seconds whether to keep reading, not a user who is already convinced. Every line has to answer "why am I still reading"; the first three screens decide the outcome.

## Before writing

Read the project before describing it: the manifest (`package.json`, `pyproject.toml`, `Cargo.toml`…), the entry points, the existing README and any docs. Identify from them what the project does in one verb and one object, what a user would otherwise use instead, and the shortest real task it completes. When the quick-start example can be run, run it; an example that fails on first copy costs more trust than a missing one.

## Skeleton

Top to bottom. An optional block with no material is skipped, never padded.

**Centered visual block** — only when the project has an icon or logo; wrap the whole block in `<p align="center">`:

- icon or logo (one image, compact)
- H1 project name
- badge row
- optional demo screenshot, GIF or asciinema

Without an icon, everything is left-aligned and the centered wrapper is dropped.

**Body** (left-aligned):

- **Introduction**: a one-sentence identity (`name + verb + object`, without adjectives such as "modern" or "blazing-fast") plus the reason to use it, answering "I already have X, why switch". 3–5 lines in total.
- **Install**: one command; separate lines per platform or language when there are several.
- **Quick start**: the smallest real scenario that runs, aimed at 5 lines (required imports and context excluded). If that is not reachable, the example was chosen badly.
- **Common usage**: 2–4 real scenarios, not an API enumeration.
- **Configuration / API**: a link to standalone documentation; the README keeps about 5 of the most used entry points.
- **License**: one line.

**Bottom line**: links to FAQ, Roadmap, Contributing and Changelog, all external to the README.

## What each sentence must earn

For every sentence, ask what the reader loses if it is deleted:

- "Whether I can use it" → keep.
- "Whether it fits my case" → keep.
- "The impression that the author worked hard" → cut.
- "A side note unrelated to what the project can do" → cut.

## Register

A README is technical documentation: written, objective, declarative sentences. It does not aim for warmth.

- No colloquial phrasing. In Chinese READMEs, spoken forms such as 「就能」「一路长到」「带过来」「不挪」「来龙去脉」 are replaced with precise written ones:
  - Colloquial: 在「世界地点」里选一座城，它的名字、规模、河流来向、海岸、山地和气候都从世界地图带过来
  - Written: 在「世界地点」中选择城镇后，其名称、规模、河流来向、海岸、山地与气候与世界地图上的对应地点同步
  - Colloquial: 鼠标停在地图上，显示指着的是什么
  - Written: 根据鼠标停留位置显示对应要素的详细信息
- No coined compressions: 「纯地形晕渲」 → 「仅含地形晕渲的底图」. Domain terms are used as they are; ad-hoc abbreviations are spelled out.
- No incidental facts unrelated to capability, such as "runs entirely in the browser, no backend or API key needed" — unless that is the key difference from the alternatives.
- The same standard holds in every language: English drops "just", "simply", "you'll", "pretty much"; Japanese uses written style throughout, without colloquial sentence-final particles.

## Examples: real, not placeholder

A placeholder gives the reader nothing to judge fit by. A real example is documentation, a sales argument and a smoke test at once.

- Placeholder: `client.do_thing(YOUR_API_KEY, "your_data_here")`
- Real: `client.translate("Hello", target="ja")  # → "こんにちは"`

## Paragraphs: bloated and lean

Bloated:

> Welcome to FooLib! 🎉 FooLib is a modern, blazing-fast, developer-friendly library for parsing configuration files. Born out of our team's frustration with existing tools, FooLib aims to provide a delightful experience for developers of all skill levels. Whether you're building a small CLI or a large distributed system, FooLib has you covered.

Lean:

> FooLib parses YAML / TOML / JSON configs into typed structs. Faster than PyYAML on files > 10MB, and unlike Dynaconf it has no runtime env-var magic — what you load is what you get.

The lean version states the identity with a verb and an object, gives two real pain points against named alternatives, and carries no adjective pile and no greeting.

## What stays out of the README

**Decoration**

- A wall of badges. At most 3–4, each answering one concrete question (build, version, license, downloads). Stars badges, "made with love" and "PRs welcome" go.
- Emoji: section-title prefixes (🚀 Quick Start, 📦 Install), ✅ / ❌ in feature lists, decorative ✨. Plain-text bullets do the job. The exception is a project that is itself about emoji, characters or glyphs.
- ASCII art, divider lines, decorative banners.

**Documentation that belongs elsewhere**

- Full API listing → docs site, `docs/`, docstrings
- Full configuration reference → standalone document
- Architecture → `ARCHITECTURE.md`
- Roadmap detail → `ROADMAP.md`
- Contribution guide → `CONTRIBUTING.md`
- Change history → `CHANGELOG.md`

**Boilerplate and redundancy**

- "Welcome to…" / "Thanks for checking out…"
- "This project was born out of…" (the origin story goes in a blog post)
- An explanation of what the install command does
- "Feel free to open an issue" (GitHub already has the button)
- A prose paragraph per feature (features are bullets)

The criterion throughout: if a first-time visitor does not need it, it is not in the README.

## Variants and exceptions

- **Multiple languages**: for a Chinese-speaking audience the README is in Chinese with a `README.en.md` beside it, each linking to the other at the top. Commands, paths and API names are not translated.
- **Very small library** (≤ 10 APIs or a single file): the README may list the whole API; splitting into `docs/` is not required.
- **Enterprise / compliance**: a disclaimer or legal block may stay, placed after License and outside the first three screens.
- **Tutorial / cookbook project**: the share of example code may be far higher than usual; the identity-and-value opening still applies.
- **CLI / TUI tool**: the demo is a terminal GIF or asciinema. GUI and web projects use a screenshot or a short GIF (< 10 s, < 5 MB).

## Diagnosing feedback

| Feedback | Cause | Fix |
|---|---|---|
| "I can't tell what it does" | No one-sentence identity | Rewrite the first sentence of the introduction with a clear verb and object |
| "Too long" | The full API is in the README | Move it to `docs/`; keep entry-point examples |
| "Reads like an ad" | Adjective pile, no pain point | Replace "blazing-fast" style words with a concrete scenario |
| "The example doesn't run" | Placeholders | Substitute a real snippet that runs when copied |
| "I can't find how to install" | Decoration pushes install off the first two screens | Remove badges and banners; move install up |
| "Looks cheap" | Emoji, decorative banners | Remove them; use plain text |
| "Too casual" / "Not formal enough" | Colloquial phrasing, warm tone, coined abbreviations | Rewrite into written declarative sentences per Register |

## Final check

- From the first 200 words alone, can a visitor say what it is, why to use it and how to start?
- Is the first paragraph free of adjective piles, emoji and greetings?
- Is the whole text free of colloquial phrasing, coined abbreviations and unrelated side notes?
- Do the examples run when copied as they are?
- Is the README under 300 lines? Beyond that it is doing the job of the docs; move the excess out.
