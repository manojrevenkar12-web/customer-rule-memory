/** Runs in CI (TEMPORAL_TEST=1), where the Temporal test server can be downloaded. */
import { TestWorkflowEnvironment } from "@temporalio/testing";
import { Worker } from "@temporalio/worker";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { defaultOutput } from "../src/domain/engine";
import { MemoryService } from "../src/platform/service";
import { InMemoryRuleStore } from "../src/platform/store";
import { createActivities } from "../src/temporal/activities";
import { reviewSignal, taskWorkflow } from "../src/temporal/workflows";
import { appt, CFG } from "./helpers";

describe.runIf(process.env.TEMPORAL_TEST === "1")("temporal workflows", () => {
  let env: TestWorkflowEnvironment;
  beforeAll(async () => { env = await TestWorkflowEnvironment.createTimeSkipping(); }, 120_000);
  afterAll(async () => { await env?.teardown(); });

  it("produces, waits for the operator's review, then learns", async () => {
    const proposer = { fromCorrection: () => [{ body: { kind: "no_delivery_day" as const, day: 4 }, scope: { customer: "c1" } }], fromEmail: () => [] };
    const service = new MemoryService(new InMemoryRuleStore(), proposer, CFG);
    const worker = await Worker.create({ connection: env.nativeConnection, taskQueue: "t",
      workflowsPath: fileURLToPath(new URL("../src/temporal/workflows.ts", import.meta.url)), activities: createActivities(service) });
    const t = appt({ eta: 4 });
    await worker.runUntil(async () => {
      const h = await env.client.workflow.start(taskWorkflow, { args: [t], taskQueue: "t", workflowId: `task-${t.id}` });
      await h.signal(reviewSignal, { accepted: { kind: "appointment", day: 5, window: [8, 16] },
        corrections: [{ id: "c1", task: t.id, customer: "c1", consignee: t.consignee, mode: t.mode, week: 0, kind: "appointment", field: "day", before: 4, after: 5 }], operator: "ops" });
      const r = await h.result();
      expect(r.output).toEqual(defaultOutput(t));
      expect(r.learned).toBe(1);
    });
    expect((await service.entries("c1"))[0]!.status).toBe("candidate");
  }, 120_000);

  it("gives up waiting after the review timeout without learning", async () => {
    const service = new MemoryService(new InMemoryRuleStore(), { fromCorrection: () => [], fromEmail: () => [] }, CFG);
    const worker = await Worker.create({ connection: env.nativeConnection, taskQueue: "t2",
      workflowsPath: fileURLToPath(new URL("../src/temporal/workflows.ts", import.meta.url)), activities: createActivities(service) });
    await worker.runUntil(async () => {
      const r = await env.client.workflow.execute(taskWorkflow, { args: [appt(), 60_000], taskQueue: "t2", workflowId: "task-timeout" });
      expect(r.status).toBe("unreviewed");
    });
  }, 120_000);
});
