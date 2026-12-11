/** A worker for the memory workflows: Postgres when DATABASE_URL is set, Claude as proposer when ANTHROPIC_API_KEY is. */
import { NativeConnection, Worker } from "@temporalio/worker";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { ClaudeProposer } from "../platform/llm";
import { MemoryService } from "../platform/service";
import { InMemoryRuleStore, PgRuleStore } from "../platform/store";
import { memoryConfig } from "../sim/run";
import { createActivities } from "./activities";

async function main() {
  const cfg = parse(readFileSync(resolve(process.cwd(), "configs/platform.yml"), "utf8"));
  const store = process.env.DATABASE_URL ? await PgRuleStore.connect(process.env.DATABASE_URL) : new InMemoryRuleStore();
  const service = new MemoryService(store, new ClaudeProposer(), memoryConfig(cfg, cfg.designs[cfg.lead]));
  const connection = await NativeConnection.connect({ address: process.env.TEMPORAL_ADDRESS ?? "localhost:7233" });
  const worker = await Worker.create({ connection, taskQueue: "customer-rule-memory", workflowsPath: fileURLToPath(new URL("./workflows.ts", import.meta.url)),
    activities: createActivities(service) });
  await worker.run();
}

main().catch((e) => { console.error(e); process.exit(1); });
