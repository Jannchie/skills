# Champion and Top-Solution Case Studies

Read this when a claim needs a concrete number or a source. Every number comes from the authors' writeups or code repositories; "not published" means the author did not state it. Competitions are listed newest first.

Kaggle discussion and writeup pages are rendered with JavaScript. Read them in a browser, through `https://r.jina.ai/<kaggle url>`, or through the site endpoint `/api/i/discussions.DiscussionsService/GetForumTopicById`.

## Contents

- Overview table
- Kaggriculture (2026)
- Orbit Wars (2026)
- PTCG AI Battle Challenge (2026)
- Lux AI Season 3 (2025)
- Lux AI Season 2 (2023)
- Kore 2022
- Hungry Geese (2021)
- Lux AI Season 1 (2021)
- Google Research Football (2020)
- Halite IV (2020)
- Evidence outside Kaggle

## Overview

| Competition | Year | Champion's route | Routes among top places | What decided it |
|---|---|---|---|---|
| Kaggriculture | 2026 | BC ↔ self-play PPO alternation + targeted planner demonstrations | Places 4–19 largely pure BC | Top-team replays + executed-action labels; the champion won on RL scale |
| Orbit Wars | 2026 | From-scratch self-play PPO, 200M | Top 3 all from-scratch PPO | Throughput × scale; semantic actions |
| PTCG AI Battle | 2026 | From-scratch self-play PPO, 2.2M, staged deck curriculum | 30 of 34 in the top 50 used PPO | Engine-computable features; generalist → specialist |
| Lux AI S3 | 2025 | IMPALA, 8×H100 | 1st, 2nd RL; 3rd, 4th imitated 1st and 2nd | Scale, opponent pool, allowing blind shots |
| Lux AI S2 | 2023 | Rules + forward simulation | Top 3 rules; best RL 4th | CPU inference limit |
| Kore 2022 | 2022 | Rules | Top 5 all rules | Key quantities analytically computable; strong open-source rule baseline |
| Hungry Geese | 2021 | HandyRL self-play + MCTS ensemble | Top 5 all used a network, most with search | Endgame search covering the weak spot |
| Lux AI S1 | 2021 | IMPALA + UPGO + teacher KL, from scratch | 1st, 2nd RL; 4th–6th IL | Teacher KL; shaping, then annealing |
| Google Research Football | 2020 | PPO self-play + style league | The top 6 with writeups all RL | Thousand-core scale, league |
| Halite IV | 2020 | Rules | Top 4 rules, 5th imitation | Joint control of a variable number of units |

## Kaggriculture (2026, 10,148 teams)

Farm management: 720 turns × many units × a shared market; payoff needs a multi-stage coordinated chain.

- **1st, M & M & P & Q** ([code](https://github.com/msdsm/kaggriculture-1st-solution), [discussion](https://www.kaggle.com/competitions/kaggriculture/discussion/745073))
  - Loop: BC → PPO → watch replays for weak spots (tomato-type crops, extreme shop combinations) → improve the planner and generate targeted demonstrations → BC again → PPO; 5 BC rounds in total.
  - 10.23M Pre-LN Transformer, 12 blocks, width 256, 8 heads; selective 2D RoPE; 264 tokens (200 cells for both sides, 40 units, global, 12 goods, a rule-updated opponent-inventory memory token, 10 order slots).
  - Final lineage about 8.29M games and 11.9B environment steps. The 10M line peaked at 17×A100 + 29×A30 (about 7 + 20 on average); the 20M line peaked at 26×A100.
  - PPO: +1/0/−1, γ=1, λ=0.97, 1 epoch, KL(teacher‖π) 0.2, entropy 1.5e-3, lr 5e-5; critic fitted first with the actor frozen; Net2Net 6 → 12 → 24 blocks.
  - Final B (sequential masks identical in training and inference, neural network throughout) was clearly stronger than Final A (neural network + inference-time rule patches + final-day search).
- **4th, Farmcore** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/farmcore-a-one-pass-transformer-trained-on-what-t)): pure BC, 21.5M; executed-action labels; draft + corrector; multi-team pretraining → single-team fine-tuning → weight averaging; 2×A100.
- **5th, 有辣条有权** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/its-sft-all-the-way-down)): pure SFT, token-by-token autoregression (worker commands → orders → STOP); winner's seat only; on the last day only winning games of the top 3, with seats that beat 1st weighted 4×.
- **7th, DECEM** ([discussion](https://www.kaggle.com/competitions/kaggriculture/discussion/745367), [code](https://github.com/Decem-Y/kaggriculture-bc)): switched from heuristics to BC for the last 9 days; 8.2M; team / date / won condition embeddings; 3-day half-life; a single 5090; RL abandoned after calculating that too few games could be flipped.
- **9th** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/from-reinforcement-learning-to-a-final-bc-agent)): RL first, then BC; 18.4M Transformer + CNN; executed-action labels; multi-time-scale history statistics; auxiliary economic and prediction targets.
- **10th, KawattaTaido** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/10th-place-bc-ppo-on-a-single-rtx-5090)): BC + PPO, 21.8M, about 23 hours in total on a single 5090 (BC 3.5h + PPO 19h ≈ 370M steps); per-turn TV guard; masks for provably losing actions; aligned tape opponents.
- **19th** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/19th-place-solo-gold-a-behaviour-clone)): probability average of 12 CNNs of 0.9M each, pure BC of 1st/3rd/7th; error diffusion worth $15–20k per game.
- **48th** ([writeup](https://www.kaggle.com/competitions/kaggriculture/writeups/48th-place-solution-policy-basin-hopping-with-ex)): 0.86M; BC → PPO → BC "basin hopping".
- The writeups of 2nd and 3rd were not public as of 2026-10.

## Orbit Wars (2026, 4,729 teams)

Real-time strategy for 2 or 4 players, 500 turns, planets orbiting a sun.

- **1st, Isaiah @ Tufa Labs** ([blog](https://tufalabs.ai/research/orbit-wars/))
  - Pure self-play PPO, no BC, no search; Rust environment with consistency tests against replays; code generated by Codex.
  - 200M: 38 layers, 16 heads, width 768; entity tokens + 17 extra tokens (player summaries, global, actor plan, value, scratch); all players computed in one forward pass.
  - Actions: a Bernoulli per source planet for whether to launch; target by query-key attention; ship count by an 8-component truncated discretized logistic mixture.
  - Reward +1 for the winner and −1 for each loser, γ=1; the value head outputs win probability as a softmax over players; policy KL + value cross-entropy against the previous best checkpoint.
  - About 2,400 B200-hours and 15B steps; the best is replaced only above a 70% win rate; int8 + NF4 quantization, switching to a 5M model with 1 second of time bank left.
  - Training-time masks made it worse; with γ=1 the leader stalls; regretted not using a league; Elo log-linear in parameter count.
- **2nd, Hober Malloc** ([writeup](https://www.kaggle.com/competitions/orbit-wars/writeups/2nd-place-solution-for-orbit-wars)): from-scratch RL started 5 days before the deadline overtook every IL-initialized model; PufferLib + CUDA, 8×H100 at 40K SPS; actions only no-op / all-in; a 19-step forward projection assuming no further launches as a feature; 4.3M; +0.5 for a win at the 500-step limit; 10B steps with the learning rate lowered in three stages.
- **3rd, Felix M Neumann** ([writeup](https://www.kaggle.com/competitions/orbit-wars/writeups/3rd-place-ab-in-den-orbit)): from-scratch PPO + PFSP; JAX environment; 177-dimensional semantic actions (send all / send as much as possible without losing the planet / capture and hold for 8 turns / just enough to capture), which sped learning up visibly; 6.2M; 1 epoch; entropy as the most important knob; at least 3 failed runs for every successful one.

## PTCG AI Battle Challenge (2026, 6,807 teams, imperfect information)

- **1st, Luca** ([writeup](https://www.kaggle.com/competitions/pokemon-tcg-ai-battle-challenge-strategy/writeups/new-writeup-1784257142000), [repository](https://github.com/yijieyuan/kaggle-pokemon-tcg))
  - From-scratch self-play PPO, 2.24M (3-layer Transformer, 256 dimensions, the Transformer holding 70.7% of parameters); JAX + the batch interface of the official C++ engine; 4×5090 at 40–60k SPS.
  - About 360M games and about 60B samples per lineage.
  - PPO: +1/0/−1, γ=0.999, λ=0.95, clip 0.2, entropy 1e-4, lr 1e-4, 4,096 concurrent games × rollout 32.
  - Actions: score the legal options (the global token as query); multi-select is autoregressive with STOP allowed only after the minimum is met; equivalent options are merged and carry their multiplicity.
  - Hidden information: only facts and bounds the ledger can prove; deliberately no Bayesian prior and no prediction of the opponent's hand.
  - 4-stage deck curriculum: broad self-play → among archetype champions → a narrowed card pool → single-deck specialists (against a ladder of frozen opponents weighted by EMA win rate).
  - At least 500 games per opponent; search helped neither in training nor at inference.
- **palsystem** ([slides](https://speakerdeck.com/ebinan92/2-kurai-kaihou-furikaeri)): PPO without BC, generalist for 12B steps → single deck for 4B steps; 2.4M, with no gain from going larger; 8×5090 at about 300 games/s; the win rate rose again only after a plateau of about 10B steps.
- **7th** ([writeup](https://www.kaggle.com/competitions/pokemon-tcg-ai-battle-challenge-strategy/writeups/7th-place-solution-for-the-ptcg-ai-battle-challeng)): 10.7M + GRU belief; an LLM parsed card effects offline into 72 kinds of effect atoms; V-trace + UPGO; PFSP over 72 frozen opponents + 110 exploiters; the "damage remaining to a knockout" feature gave +4.3pt; handwritten rules cost up to −36pt.

## Lux AI Season 3 (2025, partially observable)

- **1st, Flat Neurons** ([discussion](https://www.kaggle.com/competitions/lux-ai-season-3/discussion/569562), [code](https://github.com/tonykozlovsky/lux-ai3-pub))
  - IMPALA (V-trace + UPGO + TD(λ)) + teacher KL; the official environment, not rewritten.
  - 8×H100 (half training, half generating experience), about 4000 SPS, about 1500 parallel environments; the final model about 1.5B steps, more than 20B steps over the season.
  - 24 residual blocks + ConvLSTM + a 4-layer whole-map Transformer; auxiliary heads supervised to predict enemy positions and vision.
  - Reward: match ±1 + total score difference ±2.5 (against coasting once the result is decided); dynamic reward scaling; auto-tuned target entropy.
  - Opponents: 1/3 frozen history pool, 1/3 frozen teacher, the rest self-play; blind shots at any cell allowed.
  - Two models in one submission used at random 85/15, running an A/B on the ladder and hiding strength from imitators.
- **2nd, Frog Parade** ([write-up](https://github.com/IsaiahPressman/kaggle-lux-2024/blob/main/write-up.md)): Rust environment built test-first with differential tests, 110k steps/s; PPO, 10M ResNet; win-probability value as a softmax over both sides; teacher KL annealed from 1.0 to 5e-4; masking blind shots was, in the author's later judgment, a mistake; 3090 + 2070S for about 8 days and 300M steps.
- **3rd, aDg4b** ([discussion](https://www.kaggle.com/competitions/lux-ai-season-3/discussion/568494)): two UNets imitating 1st and 2nd; features rebuilt from what the imitated side could see at the time; trained on a laptop.

## Lux AI Season 2 (2023)

- **1st, ry_andy_** ([discussion](https://www.kaggle.com/competitions/lux-ai-season-2/discussion/407982)): rules + 2.9 seconds of forward simulation per call, a state machine of about 10 roles.
- **3rd, SiestaGuru** ([discussion](https://www.kaggle.com/competitions/lux-ai-season-2/discussion/404921)): C++ rules, statistical tuning of about 1500 parameters.
- **4th, flg** ([discussion](https://www.kaggle.com/competitions/lux-ai-season-2/discussion/406702)): the best RL; V-trace; architecture search on IL accuracy; heavy shaping for the first 65M steps, then zero-sum; dedicated upsampling of rare opening decisions; self-collision cancellation; the single-core CPU inference limit forced large models to be dropped.

## Kore 2022

The top 5 were all rule bots, all starting from the rule bot open-sourced by the Beta champion. 3rd spent about 3 weeks preparing RL and about 1 week training for little gain, noting that many quantities can be computed analytically. The best documented RL/IL solution reached only 13th (pure IL). Sources: [1st](https://www.kaggle.com/competitions/kore-2022/discussion/340035), [3rd](https://www.kaggle.com/competitions/kore-2022/discussion/342296).

## Hungry Geese (2021)

- **1st, HandyRL** ([DeNA blog](https://engineering.dena.com/blog/2021/12/distributed-reinforcement-learning-with-handyrl/)): 3 weeks and 16M games of self-play, then 4 more days and 3M games against historical models and deliberately colliding agents; TorusConv; ensembled with a Decoupled-UCT MCTS. The authors name the bias self-play learns of assuming the opponent cooperates (when two geese go for the same food, one always yields).
- **2nd, Goosebumps** ([discussion](https://www.kaggle.com/competitions/hungry-geese/discussion/263686)): BC + PUCT, only 1.3 points behind 1st; 0.42M; a data filter threshold raised repeatedly; 8 cores and two GPUs.
- **3rd, NejuMixWATORI** ([discussion](https://www.kaggle.com/competitions/hungry-geese/discussion/263735)): BC pretraining → HandyRL → several rounds of MCTS iteration; trained with UPGO, calibrated with V-trace.

## Lux AI Season 1 (2021)

- **1st, Toad Brigade** ([discussion](https://www.kaggle.com/competitions/lux-ai-2021/discussion/294993), [code](https://github.com/IsaiahPressman/Kaggle_Lux_AI_2021)): from-scratch IMPALA + UPGO + TD(λ) + frozen-teacher KL (+300 on the leaderboard within days of adding it); shaping for the first 20M steps and ±1 afterwards, training only the value before the switch; 8 → 16 → 24 blocks distilled generation by generation, about 20M; 3090 + 2070S for 14–20 consecutive days.
- **2nd, RLIAYN** ([discussion](https://www.kaggle.com/competitions/lux-ai-2021/discussion/300844)): self-written PPO + dense reward + PFSP; separate policy and value networks; by their own assessment the gap to the champion was scale, and they should have returned to a sparse reward.

## Google Research Football (2020)

- **1st, WeKick** ([discussion](https://www.kaggle.com/c/google-football/discussion/202232)): asynchronous distributed PPO starting at 800 cores; multiple value heads with different γ; zero-sum shaping; a league of style models + a final model trained against the league.
- **2nd, SaltyFish** ([discussion](https://www.kaggle.com/c/google-football/discussion/202977)): IMPALA, first against the built-in AI and then self-play, peaking at 2500 cores; masking passes by ball possession sealed off one-touch passing, and the unmasked model scored highest.
- **3rd, Raw Beast** ([discussion](https://www.kaggle.com/c/google-football/discussion/200709)): cloned ladder bots first, then IMPALA + UPGO + KL to the cloned policy + trust-region KL; RL started working only with a terminal −1/0/1 reward alone; 1/3 self-play + 2/3 fixed style opponents; a single P100 + 16 cores.

## Halite IV (2020)

The top 4 were rules; the best ML solution was 5th (per-ship imitation learning). The champion spent a month on RL, and the ships only learned to stand still: a variable number of units, long games and a need for division of labor made credit assignment unworkable. Source: [1st](https://www.kaggle.com/c/halite/discussion/183543).

## Evidence outside Kaggle

- VPT: from-scratch RL never learned to chop a tree; RL after BC crafted a diamond pickaxe; without a KL to the pretrained policy it forgot catastrophically after about 100k episodes.
- AlphaStar: Elo 149 without human data, 1540 with KL and statistics added, 1824 with exploiters added.
- OpenAI Five: a from-scratch retraining on about 20% of the resources beat the version carried forward through surgery with a >98% win rate.
- NetHack: the median score of symbolic bots is about 3× that of neural methods; pure APPO took off suddenly after a long plateau.
