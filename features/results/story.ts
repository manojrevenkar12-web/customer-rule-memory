import type { Example } from "./types";

/** The hero's story: a live rule that operators started undoing, its retirement, and what replaced it. Falls back to the
 * rule with the longest history. Pure, so it is tested. */
export function pickStory(examples: Example[]): Example[] {
  const retired = examples.filter((e) => e.log.some((l) => l.what === "retired") && e.log.some((l) => l.what === "activated"));
  for (const r of retired) {
    const end = r.log.find((l) => l.what === "retired")!.week;
    const next = examples.find((e) => e !== r && e.customer === r.customer && e.status === "active"
      && e.log.some((l) => l.what === "activated" && l.week >= end));
    if (next) return [r, next];
  }
  const longest = [...examples].sort((a, b) => b.log.length - a.log.length)[0];
  return longest ? [longest] : [];
}
