# Evaluation, Model Selection and Submission

The metrics of self-play RL and of BC are both very noisy, and training metrics are often negatively correlated with real strength. Without a trustworthy evaluation harness every experimental conclusion may be noise. **Build the evaluation first, then run experiments.**

Contents: 1 Paired evaluation · 2 Flips, not mean margin · 3 Opponent panel · 4 The open-loop tape trap · 5 Model selection · 6 Ladder mechanics · 7 Submission hygiene

## 1. Paired evaluation

- The candidate and the baseline each play the same opponent on **the same seeds, the same exogenous random events and both seats**, and the difference is what gets compared.
- Pin the randomness. If the RNG is consumed by both players' behavior (for example the number of empty plots decides what spawns), changing your own farm slightly changes the whole world. Make random events explicit inputs, or use a modified engine in which randomness depends only on the initial seed (Kaggriculture 5th, 645th). One game read +$533 unpinned and −$1,210 pinned.
- **Jitter the opening.** Two deterministic programs open identically every game, so the measurement is "one opening + noise". With a little jitter on the opponent, the reading for a zero-change candidate went from −11,389 ± 2,140 (15 games) to −677 ± 1,290 (50 games); detecting a $1k difference at two standard errors takes about 340 games (Kaggriculture 19th).
- Write the acceptance rule before looking at results. Keep a development set, a confirmation set, and a holdout used once (Kaggriculture 645th).

## 2. Flips, not mean margin

- Ladders (Elo, Bradley-Terry) count only wins and losses. Report **the number of loss→win and win→loss games** and run a sign test (Kaggriculture 7th, 645th).
- Mean margin is contaminated by winning already-won games by more. A +$3k mean that flips two games against 2nd place into losses is negative on the ladder.
- Separate "how much more I earned" from "how much less the opponent earned": a change that only reduces the opponent's earnings can rank completely differently by margin and by wins (Kaggriculture 7th).
- Estimate how many games can be flipped before investing. In losses to the three strongest teams the median deficit was about $4.7k and only 12–15% were within $2k; a steady +$1k per game would turn roughly one loss in seven into a win (Kaggriculture 7th stopped its RL effort on this calculation).

## 3. Opponent panel

- Strength is **not transitive**: the same change was +$8k against one baseline and negative against another. In the final week, evaluate every candidate against a panel of 5–7 opponents (Kaggriculture 4th).
- A reference made from your own clone shares its blind spots: the local metric ranked their own submissions correctly but could not show where the clone was losing (19th).
- The panel contains historical versions, strong public bots and opponents with different styles. Once the win rate against an old baseline saturates (around 90%) it carries no more information; keep freezing stronger checkpoints as new references (Kaggriculture 48th, GRF 6th).
- Game counts: at least 500 per opponent, since 100 is not enough (PTCG 1st); tiered evaluation of 50 → 1k → 10k → 50k games (Hungry Geese 9th).

## 4. The open-loop tape trap

- A tape does not react. On tapes, an hour-0 selling layer flipped 24 of 62 losses into wins; against opponents that react it was negative, and a ladder A/B showed no effect (Kaggriculture 645th).
- With tapes as the RL environment, the policy learns exploits that work only on the tape (Kaggriculture 7th, Snorlax). Snorlax's 95%+ win rate on tapes did not mean it could beat the reacting agent behind them.
- If tapes are used anyway: align the taped side's random events and the filled volume of every order, lend it the money it is short and deduct the loan at the end. Unaligned, an opening that differs by a few dollars makes the taped side's first purchases fail and the opponent collapses outright in about 30% of games (Kaggriculture 10th).
- **Forking real games** is more trustworthy: take a real ladder game, replay both sides from the record for the first days, then let the candidate take over its own side while the opponent continues from the record (Kaggriculture 7th; 28th called these ghost bots). First verify that replaying the original agent reproduces the game element for element (7th: 99/99).
- A change that involves market timing cannot be judged by tapes or by the simulator; only a ladder A/B can.

## 5. Model selection

- **Neither validation loss nor action accuracy can select a checkpoint** (Kaggriculture 4th: rank correlation −0.86; 19th did worse when choosing by lowest validation loss).
- Save every epoch and every update, and play each one in paired games against a fixed panel.
- Replacement rule: replace the best only when the candidate wins more than 70% against it (Orbit 1st); or the candidate plays 256 games against the champion seat of each archetype and replaces it only with a higher mean win rate (PTCG 1st).
- Evaluate the sampling policy and the greedy policy separately. Training samples and deployment uses argmax, and the two can differ greatly in strength (Kaggriculture 19th: after PPO the sampled metric was +3.0k while the deterministic agent that would be deployed was −23.3k).
- In self-play RL the only thing that can be A/B-tested reliably is learning speed; the final ceiling cannot be measured (Orbit 3rd).

## 6. Ladder mechanics (Kaggle simulation competitions)

- A new submission starts at 600 and its first ~60 games settle about 90% of its level (around 5 hours). After that the score grows roughly as a + b·ln(n), with residual noise of about ±25–50 points.
- **Path dependence is strong**: two byte-identical submissions can differ by 300–1400 points, often only because of one early loss to a just-submitted opponent whose score had not converged.
- Compare two submissions at the same number of games. Treat differences within 50 points as noise.
- Only the two most recent submissions are active, and only they enter the final evaluation. The final evaluation (Kaggriculture and others) is **a Bradley-Terry tournament over games played in about two weeks after the deadline**; ladder history and lucky openings do not count.
- Use ladder logs for A/B: put two models in one submission, choose between them at a fixed random probability, write the choice into the log, and afterwards compute real win rates grouped by opponent (Lux S3 champion: 85% a model of known strength, 15% the model under test, which also hides strength from imitators).
- Ladder ecology: among 14 public Kaggriculture implementations there was no non-transitive triple, and newer versions beat older ones 86/91 — a ladder rather than rock-paper-scissors. Tapes of the same generation do form cycles. A new style is copied by the whole field within 24 hours of becoming public.

## 7. Submission hygiene

- Before submitting, run full games through the official runner and compare with local step by step. Every online game can be identity-checked against a local twin environment (Kaggriculture 486th checked hourly).
- Do not hard-check dependency version numbers. After the Kaggriculture deadline the runtime only moved kaggle-environments from 1.32.7 to 1.33.0 with no change to game code, and every agent with a version guard crashed at startup and lost hundreds of games in a row.
- Inference time limit: measure single-step time in the submission environment first; count loading and JIT compilation into the first turn; when the time bank is nearly spent, fall back to a small model or rules (Orbit 1st switched to a 5M model with 1 second of bank left).
- Leave a day before the deadline to confirm that the final two submissions run normally on the ladder. Do not push untested code at the last moment; an agent that errors wins no games at all.
- The first turn needs a fallback for any exception: return PASS instead of crashing.
