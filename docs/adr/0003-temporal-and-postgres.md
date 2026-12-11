# 0003: Temporal workflows over a versioned Postgres store

**Decision.** Each task is a Temporal workflow that produces an output, waits for the operator's review as a signal (with a timeout) and then learns. Each customer has a long-running workflow for the weekly replay step and incoming emails, using continue-as-new. Memory is one JSON snapshot per customer with a version, plus an append-only event table.

**Why.** Reviews arrive hours or days later; a durable wait with retries is what Temporal is for. One snapshot per customer keeps replay local and fast; the version makes concurrent writers safe; the event table is the audit trail.

**Cost.** Snapshots grow with history; a production version would cap replay history per customer and archive older tasks.
