# Beyond PPO: Choosing an Algorithm

The conclusion first: **the gap between champions comes from scale, the opponent pool and the representation, not from the algorithm.** PPO and IMPALA / V-trace have both won. flg in Lux S2 compared the two on small maps and found them close. Choose the one that can be written correctly fastest and scaled most easily.

Contents: On-policy PPO · IMPALA / V-trace · UPGO and multiple value heads · Search and planning · Evolution strategies · Parameter tuning · Hierarchical and macro-action RL · Multi-unit credit assignment

## On-policy: PPO

- Champions: Kaggriculture 1st, Orbit Wars 1st–3rd, PTCG 1st/2nd, Lux S3 2nd.
- Suited to synchronous rollouts, one machine with several GPUs, and environments fast enough that the GPU is the bottleneck. It is simple to implement (Lux S3 2nd chose it because it was less work than rewriting IMPALA).
- Essentials: 1 epoch + large batch, a KL anchor, joint log-prob (summed over all units and heads); see stability-tips.md.
- Record the masks and use them when computing log-probs, or the on-policy property breaks. Positions with at most one available action are left out of the joint log-prob (Lux S1 2nd).

## Off-policy correction: IMPALA / V-trace

- Champions: Lux S1 1st (torchbeast), Lux S3 1st (8×H100), GRF 2nd (SaltyFish, thousands of CPU cores), PTCG 7th (V-trace wrapped in the PPO clip).
- Suited to distributed setups in which actors and learner are separate, there are many CPU actors, and the actors' policy lags the learner's.
- Essentials: truncate ρ and c at 1; train the value with TD(λ), λ ≈ 0.9–0.95.

## Additions to advantage estimation: UPGO, multiple value heads

- **UPGO** (AlphaStar) follows the actual return only where it exceeds the value estimate, which speeds up early learning. Used by the Lux S1 champion, Hungry Geese 3rd and GRF 3rd/5th.
- UPGO is biased: Hungry Geese 3rd trained mostly with UPGO and switched to V-trace at the end for calibration; Lux S3 6th went from 1400 to 1900+ after removing it (its loss magnitude was an order larger than the other terms).
- Multiple value heads: heads with different γ learn rewards at different time scales (GRF 1st). HandyRL learns the terminal win/loss in a `value` head and dense rewards in a `return` head and adds the advantages.
- HandyRL (open source from DeNA; used by Hungry Geese 1st and GRF 5th): the targets for policy and value are each selectable among MC / TD(λ) / UPGO / V-trace, and CPU workers can be added or removed across machines at any time. It suits distributed self-play for a small team.

## Search and planning

- **A network plus inference-time search** is generally stronger in games that can be simulated and whose positions can be enumerated. Search covers traps and endgames:
  - Hungry Geese 1st ensembled an RL agent with an MCTS agent, the MCTS handling forced kills and the length race at step 200; 2nd, BC + PUCT, was only 1.3 points behind; 3rd treated step 199 as terminal and gained far more than expected.
  - Kaggriculture 1st, Final A: on the last day it switched to a C++ planner that jointly planned tasks, routes, harvest, hauling and trading.
- Search needs a **prior that is not too certain**: an RL-trained policy is close to deterministic and makes a poor MCTS prior (Hungry Geese 2nd deliberately added an entropy penalty to BC).
- The bottleneck of search is often the opponent model, not speed: a 10× speed-up of a pure-rule MCTS gave only a small gain (a teammate of Hungry Geese 2nd).
- Search during training: in AlphaStar Unplugged, MCTS helped at inference and caused policy collapse in training; PTCG 1st/7th/15th all reported no clear gain from search in training or at inference.
- MuZero-style methods: Kaggriculture 645th abandoned a 10M MuZero for lack of compute (environment at 460k steps/s, 2.4k steps/s with the network). Not a first choice without large compute.
- In deterministic games that are cheap to query and whose key quantities are analytically computable (Kore 2022, the efficient-chess competition, Lux S2), **rules + forward simulation or search** often beat RL; learning serves the evaluation function (NNUE: 768→64 single hidden layer, trained on weak data first and continued on strong data).

## Evolution strategies and optimizing in the condition space

- Freeze the BC network and learn, with ES, only an offset in the 16-dimensional principal subspace of the team condition embedding: +$1.4k per game. This beats changing things at the action level, because adjusting the "style" lets the whole network replan together, while hand-editing a single macro decision breaks the coordination BC learned (Kaggriculture 7th).
- The same offset learned with PPO: about +$1k per game.

## Parameter tuning: SPRT, SPSA and statistical tuning

- Parameters of a rule or search bot: SPRT decides whether a change works and SPSA tunes continuous parameters (efficient-chess competition 1st/3rd, tens of millions of games).
- Perturbing many parameters at random and hill-climbing on their correlation with wins needs noise-control parameters (parameters that do nothing) and normalization by version number. Parameters with strong correlation often show no effect when actually tuned (Lux S2 3rd, about 1500 parameters).
- Optimize win rate, not MMR or Elo (Lux S2 3rd).

## Hierarchical and macro-action RL

- A daily plot plan with a deterministic executor (Snorlax, Kaggriculture 137th) reached a silver medal and capped out there; the author regretted not trying per-turn actions.
- Several people were stuck at the 80k-cash plateau (Kaggriculture 3470th: both layerings, "intent + executor" and "choose a high-level plan", stopped at the same place).
- An executor may filter illegal or plainly infeasible plans, but it **may not quietly decide which feasible plan is better**; otherwise the rules become a second policy and the model is decoration. The check: freeze the executor, replace the model with a constant output, and see whether the behavior changes (Kaggriculture 1424th).
- A meta-policy that chooses among expert routes: the opponent is not identifiable at the opening, mutually countering openings produce gradients that cancel, and PPO converges to a mixed strategy and plateaus (Kaggriculture 302nd).

## Credit assignment across units

- What champions do: one network controls every unit, with a joint log-prob and one global value.
- Per-unit value decomposition (VDN-style) was tried by several people and failed each time (Lux S3 2nd, Lux S1 6th).
- When each unit is paid only for its own work it learns not to deliver and not to feed; in a shared market supply falls, prices rise, and the opponent earns about $2.6k more per game (Kaggriculture 7th).
