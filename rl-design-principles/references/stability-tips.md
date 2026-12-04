# Stabilizing and Speeding Up RL Training

The eight principles make scale pay off and keep it fast. This file covers "scaling does not collapse", and how to collect more effective experience on the same budget. It is written around PPO; it applies equally to IMPALA / V-trace.

## Contents

1. Starting point: BC initialization or from scratch
2. Critic: separate, pre-fitted, zero-sum
3. KL anchoring: keeping the policy from drifting
4. Guards on update size
5. Entropy: set by game structure, tuned to a target
6. Growing the model with Net2Net
7. Batch size, environment count and gradient signal-to-noise
8. Reward scaling and terminal effects
9. Plateaus and the "policy basin"
10. Defenses against silent bugs
11. Published champion hyperparameters

## 1. Starting point: BC initialization or from scratch

- Strong replays, long games and long chains: initialize with BC, and **the stronger the BC the better** (imitation.md).
- Short games, short chains and ample compute: from-scratch self-play wins too, sometimes by more (the Orbit Wars top 3 and PTCG top 2 used no BC; the from-scratch run of Orbit 2nd overtook its IL-initialized version).
- A middle path: use BC only to get a strong baseline and sparring partner quickly, and train the final model from scratch.
- The clone's **playing strength** predicts strength after RL (GRF 3rd); its **validation accuracy** does not.

## 2. Critic: separate, pre-fitted, zero-sum

- **Do not share a trunk with the policy**, or freeze the policy first when sharing. The value loss rewrites the BC policy through a shared trunk (GRF 3rd and Lux S1 2nd both reported value gradients destroying the policy outright).
- After BC, **freeze the actor and fit the critic first**: collect fresh complete games with the current policy, split train and validation by game, early-stop, then train jointly (Kaggriculture 1st/9th/48th). A randomly initialized critic learns only "more money = winning" for its first few dozen iterations and scores necessary spending (buying feed) as negative advantage.
- While pre-fitting the critic the encoder can be frozen too, training only the value head (Wołczyk et al. 2024).
- After changing the reward, likewise freeze the policy and retrain the value (the Lux S1 champion did so when moving from shaping to win/loss).
- Do not update the actor while the critic is undertrained (GRF 3rd). The critic's learning rate can be 2× to several hundred times the actor's (Kaggriculture 9th: actor 1e-6, critic 3e-4).
- Make the value output **a paired zero-sum over both sides**: a softmax over the players giving win probability, or paired seat logits (Kaggriculture 1st, Lux S3 2nd, Orbit 1st). A zero-sum reward alone is not enough.
- A classification critic (W/D/L cross-entropy) is steadier than margin regression (Kaggriculture 13th). An HL-Gauss distributional value also works (PTCG 7th).
- Put dense rewards in a separate return head and the terminal win/loss in the value head, trained separately (HandyRL; the multiple value heads of GRF 1st).
- Use a high λ (0.97–1). With λ<1, value noise in intermediate states gave "clearly better early sales" a negative GAE (Kaggriculture 48th: 25 of 56 pairs, down to 10 with λ=1).

## 3. KL anchoring: keeping the policy from drifting

The most widespread stabilizer; nearly every champion has one.

- **Toward the BC teacher**: `KL(teacher ‖ π)` at a coefficient of about 0.2 (Kaggriculture 1st), or kickstarting at 1.0 with the teacher replaced by the current weights every 210 iterations (Kaggriculture 10th).
- **Toward a frozen teacher**: after adding it the Lux S1 champion gained about 300 leaderboard points within days. A policy-only teacher worked better than policy + value. The teacher was replaced by the latest model about every 20M steps.
- **Toward the last best**: policy KL + value cross-entropy against the previous best checkpoint (Orbit 1st); β=0.005, with the reference replaced only when the evaluated win rate improved by at least 3pp.
- The teacher KL can be annealed over training (Lux S3 2nd: 1.0 → 5e-4 over 10k updates).
- BC → RL without KL forgets catastrophically (VPT: after about 100k episodes) and does not recover.
- Ranking of knowledge-retention methods (NetHack, Wołczyk et al. ICML 2024, starting from a BC at about 5000 points and reaching about 10000 with retention): kickstarting (coefficient 0.5, decaying) > BC loss on expert trajectories > EWC. Use kickstarting while the policy does not yet resemble the expert; use the BC loss on expert trajectories when downstream play enters states the pretraining never saw. Turn the entropy term off while retention is on.
- The failures of "IL initialization, then RL" on personal compute (Lux S3 4th, S2 10th) all lacked a sustained KL or other retention; the successes all had one (Lux S3 1st, S2 4th, Kaggriculture 1st).

## 4. Guards on update size

- **One epoch per batch of experience** is common among champions (Kaggriculture 1st, Orbit 3rd, PTCG 24th; the Neural MMO champion changed 3 to 1). Not reusing the previous iteration's trajectories tends to be steadier.
- Adapt the learning rate to an approximate-KL target (Orbit 3rd; PTCG 24th at KL ≈ 0.004).
- **Per-turn TV guard**: one update of ordinary size can flip a near-deterministic opening purchase (for example buying 3 geese on turn 1), and each flip sends the policy into a different way of playing; the mean KL on sampled actions is about 3e-5 and shows nothing. After the update, compute the total variation of the per-turn action probabilities on a batch of positions, and if the 90th percentile exceeds 0.5, shrink the update to ½ or ¼ (Kaggriculture 10th, at 9% more time per iteration).
- **Rollback after the update**: check KL on a fixed reference minibatch after every update and undo the update when it exceeds the limit (Kaggriculture 9th).
- Long runs at a low learning rate: at 5e-5 progress stopped around 40M steps; restarted at 1e-5 the clip fraction fell from 0.26 to 0.09 and the run kept improving for 3,500 iterations (Kaggriculture 10th). Orbit 2nd lowered the rate in three stages, 1e-3 → 3e-4 → 1e-4, 24 hours each.

## 5. Entropy: set by game structure, tuned to a target

- Coefficients span a wide range: a card game has few legal options and 1e-4 is enough (PTCG 1st); an RTS with combinatorial actions uses 0.01–0.002 with annealing (Orbit 2nd). Orbit 3rd called entropy the most important knob and needed higher entropy for 4p.
- **Target entropy with automatic coefficient tuning**: one target per head, decreased linearly to 0 over 100M steps; when resuming, decrease again from a smaller initial value — a short-term drop, a stronger result (Lux S3 champion).
- Entropy is summed over heads and grows with the number of units during a game, so entropy curves have to be aligned by game phase.
- Per-action entropy is **not** effective exploration: in a long-chain economy more randomness only produces more half-finished chains and failed executions (Kaggriculture 48th). Exploration then comes from new demonstration data (section 9), not from more entropy.
- "Never acts" collapse: shift the relevant logit, raise that head's entropy coefficient to 5× early on, and truncate the rollout after N consecutive no-op steps (Orbit 2nd).

## 6. Growing the model with Net2Net

**Problem**: a bigger model makes both rollout and update heavier, so the same budget buys less experience.

**Approach**: train a small model to its plateau → map it onto a wider or deeper network that computes the same function → keep training → repeat. In a Pre-Norm Transformer, the output projections of the new blocks' attention and FFN are initialized to zero, and the residual connection makes each new block an identity (Gesmundo & Maile 2023). Examples:

- Kaggriculture 1st: 6 → 12 → 24 blocks, optionally expanding the optimizer state as well.
- Lux S1 champion: 8 → 16 → 24 blocks, each generation distilled from the previous one as teacher.
- When features or architecture change, KL distillation moves the old model into the new structure and catches up within hours (GRF 5th; the "surgery" of OpenAI Five).

Counter-example: an OpenAI Five retrained from scratch beat the version carried forward through surgery with a >98% win rate on about 20% of the resources. With a fixed environment, a finished design can simply be trained from scratch.

## 7. Batch size, environment count and gradient signal-to-noise

- Push environment count and global batch up. Fill the per-GPU batch to the memory limit and grow the global batch with more GPUs or gradient accumulation.
- Case: a 4× global batch with nothing else changed raised the win rate against a frozen expert group from 82% to about 89%.
- **Measure gradient signal-to-noise before tuning the optimizer**: split one batch in two, compute the gradient of each half, and look at their cosine similarity. Empirically cos ≈ bs/(bs+k); in one case k ≈ 1e4, so a batch of 256 carried 2.5% signal and was about 40× too small. Of that run's 70k updates, 58k showed no measurable progress. "RL does not work here" may only mean the batch is too small (Kaggriculture 645th).
- Champion scale: PTCG 1st ran 4,096 concurrent games × rollout 32 = 131,072 samples per iteration; Orbit 1st ran 8,192 parallel environments; Kaggriculture 1st ran 64 games (about 92k steps) per iteration, times several GPUs.

## 8. Reward scaling and terminal effects

- Dynamic reward scaling: a multiplier computed from a moving average of returns over about 5000 batches keeps the value target in a fixed range (Lux S3 champion).
- Potential-based shaping with `Φ = cash + asset valuation` raised the return standard deviation from $2 to $212 and telescopes exactly back to the true terminal margin (Kaggriculture 645th).
- UPGO does not always help: its loss magnitude can be an order larger than the other terms. Lux S3 6th went from 1400 to 1900+ after removing it; Hungry Geese 3rd trained with UPGO and switched to V-trace at the end for calibration.

## 9. Plateaus and the "policy basin"

When PPO plateaus near its BC starting point and no tuning moves it, the usual reason is that a new way of playing needs several stages changed correctly **at the same time**; each single change is pure cost (a cow bought with no pen and no feed), and the terminal reward gives no encouragement.

- **BC again on new expert data to hop basins**, then continue RL (Kaggriculture 48th, 1st). A sharp short-term drop after re-BC is normal (1st: 0/100 against the previous checkpoint, overtaking after about 60k games; 48th: 6.45% at epoch 1, 91.8% at epoch 22).
- Generate targeted demonstrations for weak-spot scenarios with a planner (Kaggriculture 1st).
- Start episodes from intermediate replay states to cover states self-play does not reach (Lux S2 10th).
- Let a rule bot play a random number of opening steps to diversify states (GRF 5th).
- Be patient: the RL of Lux S3 6th started learning only around 10M steps (20k games); the win rate of PTCG 2nd rose again after a plateau of about 10B steps; pure APPO on NetHack took off suddenly after a long plateau.
- Check whether it is only an opponent problem: playing only the latest self overfits; a 4p run left "hoard troops and never attack" only after the pool grew to all historical opponents (Orbit 7th).

## 10. Defenses against silent bugs

RL usually fails without an error; the score is merely low. Defenses champions reported:

- Build the simulator test-first with seed-by-seed differential tests (Lux S3 2nd, the only solution reporting zero debugging).
- Draw the model inputs in a visualizer (Lux S3 5th found many bugs this way).
- Plot explained variance separately per team and per seat (a normalization bug in one side's critic was visible only when plotted apart).
- After every RL failure, look for a bug before abandoning the method (Kaggriculture 84th).
- Checkpoints include the learner state, the complete opponent pool and the win-rate statistics; snapshot directories preserve the code version so that old models can be re-evaluated faithfully (Orbit 3rd: multi-day runs on cloud instances crashed 5–10% of the time).

## 11. Published champion hyperparameters

The Lux S3 1st column comes from the last fine-tuning config in its repository and does not represent the whole season. Orbit 1st did not publish hyperparameters.

| Item | Kaggriculture 1st | Orbit 2nd | PTCG 1st | Lux S3 1st |
|---|---|---|---|---|
| Algorithm | PPO | PPO (PufferLib) | PPO | IMPALA (V-trace + UPGO + TD(λ)) |
| γ / λ | 1 / 0.97 | 0.995 / 0.97 | 0.999 / 0.95 | 0.999 / 0.9 |
| clip | 0.2 | 0.2 | 0.2 | — |
| epochs | 1 | — | 16 minibatch steps | — |
| lr | 5e-5, linear decay to 0.25× | 1e-3 → 3e-4 → 1e-4 | 1e-4, 500-step warm-up | 1e-5, linear decay |
| entropy | 1.5e-3 | 0.01 / 0.002 | 1e-4 | auto-tuned to target entropy |
| KL | KL(teacher‖π) 0.2 | — | — | teacher KL 0.01 |
| reward | +1/0/−1 | ±1, +0.5 for a win at the 500-step limit | +1/0/−1 | match ±1 + total score difference ±2.5 |
| value coefficient | 2 (Huber) | 0.5 | 0.5 | — |
| gradient clip | 5 | — | 1.0 | 0 |
