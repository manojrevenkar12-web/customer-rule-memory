/** Temporal activities: thin wrappers over the memory service, so workflows stay deterministic and retries are safe
 * (every write goes through the store's version check). */
import type { Correction, Email, Output, Task } from "../domain/types";
import type { MemoryService } from "../platform/service";

export function createActivities(service: MemoryService) {
  return {
    async produceOutput(task: Task): Promise<Output> { return service.output(task); },
    async recordReview(task: Task, produced: Output, accepted: Output, corrections: Correction[]): Promise<number> {
      return service.review(task, produced, accepted, corrections);
    },
    async learnFromEmail(email: Email): Promise<number> { return service.email(email); },
    async endOfWeek(customer: string, week: number) { return service.endOfWeek(customer, week); },
  };
}

export type Activities = ReturnType<typeof createActivities>;
