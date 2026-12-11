# 0001: Typed rules, not free-text notes

**Decision.** Customer knowledge is stored as rules in a small typed language with scope, optional expiry and provenance, not as text notes added to the agent's prompt.

**Why.** A note cannot be checked against past work, cannot be scoped, retired or superseded, and the model may or may not follow it. In the study, notes in the prompt cut edits but made many outputs wrong that were right without memory. A typed rule is applied by code, so it is followed every time it is in scope and can be replayed.

**Cost.** Rules outside the language are not learned. New kinds are added deliberately (SKILLS.md).
