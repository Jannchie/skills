# Replay Imitation (BC): The Full Pipeline

When strong public replays exist, BC is the cheapest large gain. In the Kaggriculture top 20, places 4, 5, 7, 9 and 19 were pure BC, and 1st alternated BC with PPO. The ceiling of BC is roughly the teacher, so **teacher choice and label quality** decide the outcome; model architecture comes second.

Contents: 1 When BC is the main route · 2 Choosing the teacher · 3 Labels · 4 Mixing teams · 5 Architecture and decoding · 6 Covariate shift · 7 Metrics and model selection · 8 Handoff between BC and RL · 9 Rule patches

## 1. When BC is the main route

- Payoff appears only through a long coordinated chain (multi-stage production, running an economy): per-action exploration cannot leave the initial basin, and a demonstration has to supply the whole chain.
- Fresh top-team replays arrive daily (Kaggle's daily top-episodes dataset, or the episode API scraped directly).
- Compute cannot support 10⁶–10⁷ self-play games.

Counter-examples: Orbit Wars has short games and short chains, and from-scratch RL overtook the BC-initialized version in 5 days (2nd). Imitation in Lux S3 held 3rd and 4th but could not pass the teams it imitated, 1st and 2nd.

## 2. Choosing the teacher

- **The latest version of the strongest team.** Top teams ship a new version almost daily. Weight by recency (Kaggriculture 7th used a 3-day half-life); rebuilding the dataset every day improved the agent almost every time (10th: win rate against a strong rule bot rose from 0.835 to 0.993).
- **Learn only the winner's seat**, or "all seats of the target team + the seats of opponents that beat it" (Kaggriculture 5th, 48th). In lost games, keep only the sub-rounds that were won (Lux S3 3rd).
- Keep raising the filter threshold: keep only games in which the weakest participant's current score is above t, and raise t as the competition advances. Almost every raise made the agent stronger (Hungry Geese 2nd).
- **Cloneability**: a reactive teacher clones cleanly; a long-horizon planning teacher clones poorly turn by turn (Kaggriculture 4th). A teacher that looks only at exogenous events and never at the opponent can even be replayed as a recording (116th).
- **Do not use your own heuristic as the only teacher**: the student's ceiling is the teacher. A heuristic is suited to **generating targeted demonstrations** for specific weak spots (Kaggriculture 1st observed poor play with tomato-type crops and extreme shop combinations, improved the planner, generated 100 demonstration games for each and mixed them into the next BC round).
- The stronger the BC starting point, the better. "Leave BC a little weak so RL has room to explore" is a wrong intuition (Kaggriculture 30th, self-reported).

## 3. Labels: what the engine actually executed

Kaggriculture 4th named this the single most valuable change. Many top teams deliberately place oversized orders and let the engine truncate them silently: some teachers had only 2–30% of their sell orders filled, and 87% of one teacher's purchases never executed. A student that clones requested actions learns to place empty orders — trained in one world, competing in another.

- Step every replay through the local engine with bit-exact money checks. Keep only trades that executed, cancel out buy/sell pairs within the same turn, turn invalid commands into PASS, and correct quantities to the filled volume (4th, 9th and 10th all did this).
- Compute every input feature from the same re-simulated record so that features agree with labels.
- Effect: for the same model, wins against the previous strongest version rose from 3/24 to 12/24 after cleaning, and to 23/24 after adding one feed guard.
- Under imperfect information, rebuild features from **what the imitated side could see at the time**; do not train on the omniscient state stored in the replay (Lux S3 3rd considered this the most important step).
- Check whether the data pipeline silently drops samples: 19th lost more than half the games of two teachers to a truncation bug.

## 4. Mixing data from several teams

- Independent top teams agree on only 66–68% of decisions, while a student can reach 88% agreement with its own teacher. Trained on a mix of teams, adjacent decisions come from different plans and do not fit together (Kaggriculture 4th).
- Recommended stages: **multi-team pretraining → single-team fine-tuning** (4th: +$9.2k, 89/96 wins) → optional weight averaging (two sets of weights fine-tuned on different submissions from the same pretraining: +$3.3k, 46/48; averaging across different teams got worse).
- Condition embeddings: add team / date-bucket / won embeddings to the global token and request "strongest team, latest version, won=1" at inference (Kaggriculture 7th). Switching teacher is then a one-line config change.
- Exception: when several teams play the same skeleton, mixing is better (19th: 1st, 3rd and 7th all played the four-quadrant layout).

## 5. Architecture and decoding

- Action parameterization: units output a target-cell pointer plus a task type and leave movement to shortest paths; units are decoded autoregressively in execution order, or drafted and then repaired by a corrector (see principle 2 in SKILL.md).
- Train with teacher forcing: later units see the teacher's choices for earlier units. At inference they see the model's own.
- **Rare actions**: a purchase that happens with 20% probability per step never happens under argmax. Use an expected-quantity accumulator (error diffusion) that executes once the accumulated value reaches 1 (7th, 19th; 19th valued it at $15–20k per game).
- Marginalize over the top-k (task, target) plans before choosing the primitive action; "move east" is often right for several targets (7th).
- Logit adjustment: subtract the training-set class prior at inference (β=1), +$3.2k and 44/48 (4th).
- Argmax generally beats sampling (4th: equal money, fewer wins with sampling). Lux S3 2nd sampled under fog of war.
- Averaging the probabilities of several independently trained networks helps only across "families" built from different views of the data; more networks from the same family add nothing (19th).
- Training from scratch and taking the last epoch beat fine-tuning an older network, and beat choosing the epoch with the lowest validation loss (19th).

## 6. Covariate shift: the main failure mode of BC

- What it looks like: a clone with 96.7% held-out accuracy went 0/18 on its own (Kaggriculture 645th). In positions from the top team's own games the actions matched 0.91–0.99; in free play from day 6 onward only 0.26–0.40 matched (19th). The money is lost in states the teacher never visited.
- Diagnosis: compare the action distribution in free play with the teacher's (does PASS explode; is the share of moves normal while the action taken on arrival collapses).
- Fixes:
  - DAgger: have the teacher (or a planner) label the student's own states.
  - Close the data gap with a rule. The teacher always feeds its animals with wheat it grew, so the state "barn empty + animals hungry" never occurs in the data and the clone gets stuck there → a feed guard rule (Kaggriculture 4th).
  - Break spurious correlations. The network learned "little wheat in the barn → buy land". Randomly perturb that state quantity on 30% of samples, recompute every dependent feature, and keep the loss only on heads that legitimately depend on it: +$45k (4th).
- **Agreement does not predict playability**: a router clone at 97% agreement collapsed earlier than a heuristic clone at 77%. What matters is whether the agent can return after it deviates.

## 7. BC metrics and model selection

- Validation accuracy and money earned in play had rank correlation −0.86 (Kaggriculture 4th). The best validation score came from a data leak, and that checkpoint went bankrupt in play.
- BC45, with the lower loss, lost to BC37 (48th).
- Select only on money and wins in paired same-seed games. Save a checkpoint every epoch.
- Exceptions: the clone's **playing strength** does predict strength after RL (GRF 3rd), so making BC as good as possible first is worth it. BC accuracy can also coarsely screen representations and architectures (Lux S1 and S2 both ran architecture search on imitation accuracy), but it should not decide model size, because the gain from widening shows only after RL.

## 8. Handoff between BC and RL

- The champion's loop: BC → PPO → analyze replays for weak spots → targeted demonstrations → BC again → PPO (Kaggriculture 1st repeated it for 5 rounds).
- **A sharp short-term drop after re-BC is normal**: 1st went 0/100 against its previous checkpoint after re-BC and overtook it after about 60k more games of PPO; 48th's second BC round had a 6.45% win rate against PPO15 at epoch 1 and 91.8% at epoch 22.
- "Policy basin hopping": PPO only fine-tunes the way of operating it already knows and rarely samples a complete new production combination. BC on new expert data changes buying, production, hauling and selling together (48th).
- The handoff needs a KL anchor to the BC policy, a critic pre-fitted with the actor frozen, and a low learning rate (see stability-tips.md §2–4). Without them IL → RL often fails (Lux S3 4th did not get it working in two to three weeks; VPT without KL forgot catastrophically after about 100k episodes).
- The BC loss itself can carry an entropy term and a KL to the initial policy: `CE − β·H + α·KL(initial‖current)` with β=0.1, α=0.05 (the final BC stage of Kaggriculture 1st).

## 9. Rule patches

On top of BC, most "common sense" rules are neutral or negative, and the same rule can change sign under different weights (a drought-rescue watering rule was +$1.6k on one model and −$2.8k on the next). The rules that survive are almost all rules that **stop the engine from destroying assets**:

- Sell end-of-day overflow first: simulate that night's unloading and sell in advance what the barn cannot hold.
- Final-day delivery: a unit carrying goods returns to the barn when the remaining steps equal its distance to the barn.
- Liquidate at the end; stop investments that cannot pay back.
- Resource guard: buy exactly as much feed as is missing this turn.

Add a rule only for a **measured** failure, and give every rule a switch that, when off, reproduces the parent version bit for bit.
