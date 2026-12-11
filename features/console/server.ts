/** One demo memory per server process: the console drives it week by week. Postgres when DATABASE_URL is set. */
import { Demo } from "@/src/sim/demo";
import { describe } from "@/src/domain/types";
import { InMemoryRuleStore, PgRuleStore, type RuleStore } from "@/src/platform/store";

let demo: Promise<Demo> | null = null;

async function store(): Promise<RuleStore> {
  return process.env.DATABASE_URL ? PgRuleStore.connect(process.env.DATABASE_URL) : new InMemoryRuleStore();
}

export function getDemo(reset = false): Promise<Demo> {
  if (!demo || reset) demo = store().then((s) => new Demo(process.cwd(), s, 6));
  return demo;
}

export async function view(d: Demo) {
  const customers = await Promise.all(d.custs.map(async (c) => ({
    id: c.id, name: c.name,
    entries: (await d.service.entries(c.id)).map((e) => ({ id: e.id, rule: describe(e.rule), status: e.status, sources: e.sources.length,
      replay: e.replay ? { explains: e.replay.explains, breaks: e.replay.breaks, precision: e.replay.precision } : null, log: e.log })),
  })));
  return { week: d.week, weeks: d.w.weeks, log: d.log.map((r) => ({ week: r.week, tasks: r.tasks, edits: r.edits, rightFirst: r.rightFirst,
    activated: Object.values(r.changes).flatMap((c) => c.activated), retired: Object.values(r.changes).flatMap((c) => c.retired) })), customers };
}

export type ConsoleView = Awaited<ReturnType<typeof view>>;
