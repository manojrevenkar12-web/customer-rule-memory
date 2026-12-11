/** Where a customer's rule memory lives: in memory for tests and the demo, in Postgres in production. One row per
 * customer holds the memory snapshot with a version for optimistic concurrency; every rule event is also appended to an
 * audit table. */
import type { Snapshot } from "./memory";

export interface RuleStore {
  load(customer: string): Promise<{ snapshot: Snapshot; version: number } | null>;
  save(customer: string, snapshot: Snapshot, version: number): Promise<number>;
  customers(): Promise<string[]>;
}

export class ConflictError extends Error {}

export class InMemoryRuleStore implements RuleStore {
  private rows = new Map<string, { snapshot: Snapshot; version: number }>();
  async load(customer: string) {
    const r = this.rows.get(customer);
    return r ? { snapshot: structuredClone(r.snapshot), version: r.version } : null;
  }
  async save(customer: string, snapshot: Snapshot, version: number) {
    const cur = this.rows.get(customer)?.version ?? 0;
    if (cur !== version) throw new ConflictError(`memory for ${customer} changed (version ${cur}, expected ${version})`);
    this.rows.set(customer, { snapshot: structuredClone(snapshot), version: cur + 1 });
    return cur + 1;
  }
  async customers() {
    return [...this.rows.keys()].sort();
  }
}

type Pool = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };

export class PgRuleStore implements RuleStore {
  constructor(private pool: Pool) {}
  static async connect(url: string): Promise<PgRuleStore> {
    const pg = await import("pg");
    const pool = new pg.default.Pool({ connectionString: url, max: 5 });
    const s = new PgRuleStore(pool);
    await s.migrate();
    return s;
  }
  async migrate() {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    await this.pool.query(readFileSync(resolve(process.cwd(), "db/schema.sql"), "utf8"));
  }
  async load(customer: string) {
    const r = await this.pool.query("select snapshot, version from customer_memory where customer = $1", [customer]);
    return r.rows[0] ? { snapshot: r.rows[0].snapshot as Snapshot, version: Number(r.rows[0].version) } : null;
  }
  async save(customer: string, snapshot: Snapshot, version: number) {
    const res = version === 0
      ? await this.pool.query("insert into customer_memory (customer, snapshot, version) values ($1, $2, 1) on conflict do nothing", [customer, JSON.stringify(snapshot)])
      : await this.pool.query("update customer_memory set snapshot = $2, version = version + 1, updated_at = now() where customer = $1 and version = $3", [customer, JSON.stringify(snapshot), version]);
    if (!res.rowCount) throw new ConflictError(`memory for ${customer} changed since version ${version}`);
    const events = snapshot.entries.flatMap((e) => e.log.map((l, i) => [customer, e.id, i, l.week, l.what, l.detail ?? null]));
    for (const ev of events) await this.pool.query("insert into rule_events (customer, entry, seq, week, what, detail) values ($1,$2,$3,$4,$5,$6) on conflict do nothing", ev);
    return version + 1;
  }
  async customers() {
    return (await this.pool.query("select customer from customer_memory order by customer")).rows.map((r) => r.customer as string);
  }
}
