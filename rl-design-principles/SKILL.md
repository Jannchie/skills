---
name: rl-design-principles
description: Designs, reviews and debugs reinforcement-learning (RL) and imitation-learning (BC) training for competitive and simulation game agents, covering route selection (rules or search, replay BC, BC plus RL, from-scratch self-play), environment, action space, observation, model, reward, opponents, replay data, evaluation and checkpoint selection, and PPO/IMPALA stabilization. Grounded in winning Kaggle simulation-competition solutions (Orbit Wars, PTCG, Kaggriculture, Lux AI and others). Use when the user mentions RL, PPO, self-play, behavior cloning, imitating top-team replays, a Kaggle simulation competition or game AI, or reports training that does not converge, policy collapse, a plateau, high BC accuracy that still loses, or asks whether RL is worth adding. Chinese cues include 强化学习, 模仿学习, 自博弈, 训练不收敛, 策略崩溃, 平台期, 该不该上 RL.
---

# RL Design Principles

For agents that play competitive or simulation games.

The recipe for a strong agent is two sentences: **make "a bigger model and more experience give a stronger agent" true**, then **make both as large as possible without collapse**. The idea underneath is The Bitter Lesson: methods that turn compute into learning and search win in the end, while human priors pay off early and then cap out.

"Experience" does not come only from self-play. In recent winning solutions it has two sources, and choosing the wrong source costs far more than choosing the wrong algorithm:

- **Own exploration** (self-play RL): the highest ceiling, provided the compute exists and the game's payoff chain is short enough to be found by exploration.
- **Other people's games** (BC on top-team replays): the cheapest large gain, provided fresh strong replays exist. The ceiling is roughly the teacher.

Competition results are cited as "Kaggriculture 4th", meaning the 4th-place solution. Numbers and links for every citation are in [references/case-studies.md](references/case-studies.md).

## Step 0: choose the route

Decide with the table below and **state the decision in the first paragraph of the plan**. Champions are almost always the team that could spend its compute on RL or search; places 3–20 are largely people imitating places 1 and 2.

| Conditions | Lean toward | Evidence |
|---|---|---|
| Small, fixed action set per unit and step; short reward chain; large compute | **From-scratch self-play PPO/IMPALA**, no BC needed | Orbit Wars 1st–3rd all from-scratch self-play, and the 2nd-place from-scratch run overtook its BC-initialized version within 5 days; PTCG 1st/2nd from-scratch PPO; Lux S3 1st/2nd RL |
| Long games, many units, payoff only through a multi-stage coordinated chain (buy → build → haul → feed → harvest → sell); **strong replays published daily** | **BC on top-team replays as the main route**, RL only as refinement on top | Kaggriculture 4th, 5th, 7th, 9th, 19th pure BC; 1st = BC ↔ PPO alternation + 8.3M self-play games |
| Same, but no strong replays | Build a strong teacher from rules or a planner → BC it → RL | Kaggriculture 1st used a heuristic planner to generate demonstrations for weak-spot scenarios |
| Actions are combinatorial structured commands, key quantities are analytically computable, or a strong rule baseline is open source | Rules + forward simulation or search; learning only for the evaluation function | Kore 2022 top 5 and Halite IV top 4 all rules; NNUE in the efficient-chess competition |
| Very tight inference budget (single CPU core, seconds) | Small model, distillation, rules to fill gaps | Lux S2: large models dropped for slow inference, top 3 were rule bots |

The mechanism behind the table: per-action entropy exploration produces **half-finished chains** — a cow bought with no pen built and no feed is pure cost and zero return — so RL in a long-chain economy cannot leave its initial basin by itself, whereas BC demonstrates the whole chain at once. See [references/imitation.md](references/imitation.md).

**Run two routes in parallel**, each keeping a fallback, a current best and a current experiment. A wrong route costs a month; running in parallel costs half the effort.

## The eight principles

Principles 1–6 make scale pay off and keep it fast; 7 and 8 decide where experience comes from and how strength is known. Hold each against three tests: **scaling does not collapse, scaling does not slow down, scaling pays off** (the necessary information and actions can all be expressed).

### 1. Environment: a fast, bit-exact simulator comes before everything

- Rewrite it in Rust or C++ (a coding agent can do this in one pass) and **differential-test it against the official implementation step by step**: compare the full state every step (money at IEEE-bit level, every cell, private areas, the market), with CI running games of mixed random and illegal actions. Lux S3 2nd did this test-first and reported zero simulator debugging.
- Make exogenous random events (spawns, card draws, shop unlocks) **explicit inputs** so evaluation can pin them. The RNG may be consumed by both players' behavior (the number of empty plots decides which shop opens), so the same seed does not mean the same random sequence.
- Measure the bottleneck before optimizing. An environment at 460k steps/s that drops to 2.4k steps/s with the network attached is common: **network inference and the update are usually the bottleneck** (batched inference, `torch.compile` or CUDA graphs, no per-step CPU–GPU sync).
- A JAX environment running entirely on GPU (`lax.scan` over a whole game) works, at the price of compile time and readability. CPU environments with batched GPU inference are the steadier default.
- On the submission side, run full games through the official runner and compare step by step with local. **Do not hard-check dependency version numbers**: after the Kaggriculture deadline the runtime changed only a version number, and every agent with a version guard crashed.

### 2. Action space: express every strategy, with a parameterization that fits the game

- By default, express every action of the smallest unit. A mask blocks only actions **the engine treats as no-ops** and actions that are **provably losing**, and each mask is checked against top-team replays to confirm it removes nothing they actually play.
- Over-strict training-time masks seal strategies off (Lux S3 2nd masked blind shots and lost to 1st, which allowed them; Orbit 1st got worse with a "don't fly into the sun" mask during training and added it back only at inference). Knowledge that can be expressed as a feature goes in as a feature first.
- **Reparameterizing is not constraining**: units output a target-cell pointer and leave movement to a shortest-path rule (Kaggriculture 4th/10th); targets are chosen with query-key attention and quantities with a discretized logistic mixture (Orbit 1st); semantic actions ("just enough to capture", "send everything") speed learning up visibly (Orbit 3rd).
- **Units have to see each other's decisions**: decode autoregressively in engine execution order with a resource ledger (barn stock, money, order slots), or draft the whole turn and repair it with a self-attention corrector (Kaggriculture 4th: removing the corrector dropped the result from $100k to $14k). A (cell, operation) pair taken by an earlier unit is masked directly.
- Merge equivalent options into one token and keep the multiplicity. Split multi-select into autoregressive single picks, with STOP allowed only once the minimum is met (PTCG 1st).
- Upsample rare but critical decisions (opening bid, spawn location): dedicated actors play only the first few dozen steps and discard the rest (Lux S2 flg).
- Joint log-prob: the log-probs of all units and all heads are summed as the probability of one action.

### 3. Observation: lose no information; what the engine can compute becomes a feature, not a rule

- Information is lost only where the rules decide visibility. Features and model lose nothing further.
- **Feed the network the quantities the engine can compute exactly.** This often pays more than changing the architecture: damage remaining to a knockout (PTCG 7th, +4.3pt), a reachability tensor (Orbit 3rd), a 19-step forward simulation assuming nobody launches again (Orbit 2nd), price impact and liquidation value (Kaggriculture 10th).
- The test for adding a feature: learning-efficiency gain > exploration cost + the training cost it adds to every step. A feature that is better under BC can be worse after RL (the calendar one-hot of Kaggriculture 10th); judge by matches after RL.
- Imperfect information: **no top team explicitly predicted the opponent's hand.** They used certain facts and bounds derived from public history (PTCG 1st deliberately avoided Bayesian priors), a rule-updated token estimating the opponent's inventory (Kaggriculture 1st), or recurrent memory (GRU, ConvLSTM) that carries the belief implicitly.
- The value network may see the full state (a centralized critic, unused at inference): Lux S3 2nd/5th/10th did so for roughly 2× sample efficiency.

### 4. Model: an entity Transformer, sized by results after RL

- Entity tokens (cells, units, goods, global), each type with its own projection. Spatial relations use relative position bias or 2D RoPE (removing it loses strength). A grid board can also use a ResNet + SE without batch norm.
- With little compute and short training a Transformer is not necessarily steadier: the Neural MMO 2023 top 3 and Hungry Geese 2nd found simple CNN/MLP models better, or Transformer training unstable. Architectural advantages show only at large experience.
- Scaling laws differ by competition: Orbit 1st saw Elo log-linear in parameter count (200M with int8/NF4 quantization); the PTCG top 10 saturated at 2–11M; the Kaggriculture front ran 10–22M. **The gain from widening often appears only after RL** and is invisible in BC metrics (Kaggriculture 10th).
- Between throughput and capacity, lean toward capacity (several Lux S3 teams regretted a model that was too small). Deepen step by step with Net2Net (zero-initialize the output projection of each new block so the function is unchanged); see [references/stability-tips.md](references/stability-tips.md).
- The deployment constraint sets the ceiling from the other side: measure single-step inference time in the submission environment first, and keep a small-model fallback for when the time bank runs low.

### 5. Reward: the goal is winning; shaping is only for getting started, and the end state is zero-sum win/loss

- Default: terminal +1/0/−1, zero in between, γ=1. The PPO runs of Orbit 1st–3rd, PTCG 1st/2nd and Kaggriculture 1st all used this.
- Shaping may be used to get started and is then annealed away. Before removing it, **freeze the policy and retrain the value alone** (Lux S1 champion). "Only the sparse reward remains at the end" is not settled (Lux S3 5th improved more slowly after switching to sparse); the safe statement is that the final reward stays close to win/loss and is zero-sum. Potential-based shaping `F = Φ(s') − Φ(s)` telescopes exactly back to the terminal objective and leaves the optimal policy unchanged.
- To distinguish a big win from a narrow one, add a small margin term and keep win/loss dominant: `sign(m) + 0.1·tanh(m/scale)`.
- Zero-sum has to hold in the value too: a zero-sum reward is not enough, the value output must be a paired zero-sum output for both sides (Lux S3 6th's RL started working only at this step).
- Per-unit credit assignment makes units mind only their own account (no deliveries, no feeding), which in a shared market amounts to handing money to the opponent.
- Watch terminal behavior: γ=1 with a win/loss reward makes the leader stall (Orbit 1st); discounting a win that only arrives at the step limit breaks the stalemate (Orbit 2nd).

### 6. Opponents: current-policy self-play as the base, plus a history pool and real opponents

- Both seats run the current π_θ and the experience of both sides is used for the update (Kaggriculture 1st, Orbit 1st, Lux S3 2nd).
- Add a frozen history pool with PFSP, weighting by how hard an opponent is to beat, for example w = 0.15 + (1−wr)². Playing only the most recent self overfits; Orbit 1st regretted not running a league.
- Pure mirror self-play under a margin reward has expected margin 0, and any improvement strengthens the opponent in step. Use a win/loss reward or a league.
- Replays of real opponents can serve as sparring partners, but **an open-loop tape does not react**: its random events and fill volumes have to be aligned (otherwise the opponent collapses at the opening in 30% of games), and it can only be part of the pool, or the policy learns exploits that work on the tape alone.
- With several archetypes (decks, 2-player and 4-player), train a generalist first and then split into specialists (PTCG 1st/2nd; Orbit trained 2p and 4p separately).
- Self-play in multiplayer games learns policies that assume the opponent cooperates (when two geese go for the same food, one always yields) and then dies early against real opponents. Remedies: add deliberately colliding opponents to the pool, or back the policy with a search that assumes more aggressive opponents (Hungry Geese 1st).
- In a game that can be simulated, a fast and exact **endgame or forced-kill search** beside the network often pays more than expected (Hungry Geese 1st/3rd, the final-day planner of Kaggriculture 1st).

### 7. Replay data: teacher quality sets the ceiling of BC

When public replays exist, this principle is often worth more than principles 1–6 combined. The essentials, with details in [references/imitation.md](references/imitation.md):

- The teacher is **the latest version of the strongest team**, weighted by recency. Rebuilding the dataset every day makes the agent stronger almost every time.
- Labels are **what the engine actually executed**, not the requested action (top teams place many oversized orders that the engine silently truncates).
- Multi-team data: pretrain on many teams, then fine-tune on one; or train mixed with team / version / won condition embeddings and request "strongest team, latest version, won=1" at inference.
- Do not use your own heuristic as the only teacher. The stronger the BC starting point the better; "leave BC a little weak so RL has room to explore" is a wrong intuition.
- A rare stochastic purchase never happens under argmax: use an expected-quantity accumulator (error diffusion).

### 8. Evaluation: trust only win/loss flips in paired games

Details and ladder mechanics are in [references/evaluation.md](references/evaluation.md):

- Select models only on **paired games with the same seed and both seats**. Report the number of loss→win and win→loss flips, not the mean margin.
- **Validation loss and action accuracy do not predict strength** (Kaggriculture 4th: rank correlation −0.86; a clone with 96.7% accuracy went 0/18). BC accuracy is only a coarse screen for representations and architectures.
- Use a panel of 5–7 opponents, since strength is not transitive. A reference made from your own clone shares its blind spots.
- At least several hundred games per opponent. Save a checkpoint every epoch or update and select by playing each one.

## Workflows

### Designing a new plan

1. Settle the route in Step 0 and write down why the other routes were not chosen.
2. Build principle 1 (environment and differential tests) first, then principle 8 (the paired evaluation harness). Without these two, no later experiment can be trusted.
3. Go through principles 2–7, giving the choice and the reason for each and holding each against the three tests.
4. Give a starting configuration (next section), then tune for the task.

### Starting configuration

PPO, compiled from the public Kaggriculture 1st config and the Orbit and PTCG champions:

- γ = 1, λ = 0.97–0.99; clip 0.2; **1–2 epochs per batch of experience** (most champions use 1).
- Learning rate from 5e-5, down to 1e-5 for long runs; Adam ε 1e-5; gradient clipping.
- Entropy coefficient by action structure: about 1e-4 for card games with few legal options, about 1e-2 with annealing for an RTS with combinatorial actions; or set a target entropy and tune the coefficient automatically.
- KL regularization: KL(teacher‖π) toward the BC teacher at about 0.2 (Kaggriculture 1st), or 0.005 toward the last best checkpoint; periodically replace the reference with the current strongest.
- A separate critic, or freeze the actor and fit the critic before joint training.
- Several hundred environments × 64–256 steps per GPU; the global batch as large as possible.
- IMPALA / V-trace wins too (Lux S1 and S3 champions). The algorithm is not the deciding difference; see [references/algorithms.md](references/algorithms.md).

### Reviewing an existing plan

Produce one table. Under "Verdict", separate **unintended anti-patterns** (change them) from **deliberately introduced priors** (ask what was given up and whether the prior is meant to be removed later):

```markdown
| Principle | Current approach | Verdict | Recommendation |
|---|---|---|---|
| 0 Route | ... | conforms / deviates (reason) | ... |
| 1 Environment | ... | ... | ... |
| ... (2–8) | ... | ... | ... |
```

### Diagnosing a training problem

| Symptom | Check first |
|---|---|
| Experience volume will not grow; GPU waits on CPU or the reverse | Principle 1: time the environment, inference and the update separately |
| High BC accuracy, but the agent collapses when it plays on its own | Covariate shift: action distribution in free play versus the teacher; DAgger, executed-action labels, spurious correlations ([imitation.md](references/imitation.md) §6) |
| PPO plateau that no tuning moves | Gradient signal-to-noise (cosine between the gradients of two half-batches), critic calibration, policy basin → BC again on new expert data to hop basins ([stability-tips.md](references/stability-tips.md) §7, §9) |
| Policy suddenly weaker and does not recover; an opening flipped by a single update | Reference KL, per-turn TV guard, rollback when post-update KL exceeds the limit ([stability-tips.md](references/stability-tips.md) §3–4) |
| Picks the same move from very early on | Entropy target ([stability-tips.md](references/stability-tips.md) §5) |
| Wins locally, loses on the ladder; collapses against a new opponent | Principle 6 opponent diversity; principle 8 panel and the open-loop tape trap |
| 0/100 against the old version after a second BC | Expected; continue RL before judging (Kaggriculture 1st overtook after about 60k games) |
| No error anywhere, but the score is low | Silent bug: visualize the model inputs, run the differential tests, plot explained variance per team ([stability-tips.md](references/stability-tips.md) §10) |

## References

- [references/imitation.md](references/imitation.md) — the full replay-BC pipeline: teacher choice, executed-action labels, mixing teams, condition embeddings, decoding, covariate shift, the BC ↔ RL handoff. Read when using replays or BC.
- [references/stability-tips.md](references/stability-tips.md) — stabilizing RL training: BC initialization, critic pre-fitting, teacher and reference KL, TV guard, entropy targets, learning rate, Net2Net, batch size and gradient signal-to-noise, basin hopping, and a table of published champion hyperparameters. Read when giving hyperparameters or diagnosing training.
- [references/evaluation.md](references/evaluation.md) — paired evaluation, flip counts, opponent panels, forking real games, pinning randomness, Elo / Bradley-Terry ladder mechanics and submission strategy. Read when selecting models or deciding what to submit.
- [references/algorithms.md](references/algorithms.md) — beyond PPO: IMPALA / V-trace, UPGO, TD(λ), MuZero, evolution strategies, search and NNUE. Read when considering a different algorithm.
- [references/case-studies.md](references/case-studies.md) — concrete numbers and sources for champion and top solutions per competition. Read when a claim needs a citation.
