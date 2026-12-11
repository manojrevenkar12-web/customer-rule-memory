/**
 * Workflows. taskWorkflow: produce an output with the customer's live rules, wait for the operator's review (signal),
 * learn from the edits. customerMemoryWorkflow: one per customer, runs the weekly replay/activation/retirement step,
 * and takes customer emails as signals. Deterministic: all I/O is in activities.
 */
import { condition, continueAsNew, defineQuery, defineSignal, proxyActivities, setHandler, sleep } from "@temporalio/workflow";
import type { Correction, Email, Output, Task } from "../domain/types";
import type { Activities } from "./activities";

const act = proxyActivities<Activities>({ startToCloseTimeout: "1 minute", retry: { maximumAttempts: 5, initialInterval: "2 seconds" } });

export interface ReviewSignal { accepted: Output; corrections: Correction[]; operator: string }
export const reviewSignal = defineSignal<[ReviewSignal]>("operatorReview");
export const emailSignal = defineSignal<[Email]>("customerEmail");
export const statusQuery = defineQuery<string>("status");

export async function taskWorkflow(task: Task, reviewTimeoutMs = 72 * 3600 * 1000): Promise<{ output: Output; status: string; learned: number }> {
  let review: ReviewSignal | undefined;
  let status = "producing";
  setHandler(reviewSignal, (r) => { review = r; });
  setHandler(statusQuery, () => status);
  const output = await act.produceOutput(task);
  status = "awaiting review";
  const reviewed = await condition(() => review !== undefined, reviewTimeoutMs);
  if (!reviewed || !review) { status = "unreviewed"; return { output, status, learned: 0 }; }
  status = "learning";
  const learned = await act.recordReview(task, output, review.accepted, review.corrections);
  status = "done";
  return { output, status, learned };
}

export async function customerMemoryWorkflow(customer: string, week = 0, weeks = 52): Promise<void> {
  const inbox: Email[] = [];
  setHandler(emailSignal, (e) => { inbox.push(e); });
  for (let k = 0; k < 4 && week < weeks; k++, week++) {
    await sleep("7 days");
    while (inbox.length) await act.learnFromEmail(inbox.shift()!);
    await act.endOfWeek(customer, week);
  }
  if (week < weeks) await continueAsNew<typeof customerMemoryWorkflow>(customer, week, weeks);
}
