# 0002: Replay before a rule goes live

**Decision.** A candidate goes live only when, applied on top of the live rules to the customer's past tasks, it explains at least two accepted outputs and has at least 90% precision over the last three weeks; or when the customer stated it in an email and nothing contradicts it.

**Why.** A single correction is often a one-off, and the model over-generalises scope. Activating on first evidence (the `learn_no_replay` design) causes most of the harm in the study.

**Cost.** Rare rules wait, or are never learned. Support is counted over the whole history so a rare rule can still accumulate it; precision is judged on recent weeks so a rule that changed is judged on what operators accept now.
