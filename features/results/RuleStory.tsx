"use client";
import { motion, useReducedMotion } from "motion/react";
import { color, motion as m } from "@/shared/tokens";
import type { Example } from "./types";
import s from "./RuleStory.module.css";

const MARK: Record<string, { label: string; fill: string }> = {
  proposed: { label: "Proposed", fill: color.sheet }, activated: { label: "Live", fill: color.signal }, retired: { label: "Retired", fill: color.harm },
  expired: { label: "Expired", fill: color.harm }, superseded: { label: "Superseded", fill: color.people }, narrowed: { label: "Narrowed", fill: color.quiet },
  reopened: { label: "Reopened", fill: color.sheet }, rejected: { label: "Rejected", fill: color.quiet },
};

/** One customer's rules on a week track: when each was proposed, went live, and was retired. */
export function RuleStory({ rules, weeks, customer }: { rules: Example[]; weeks: number; customer: string }) {
  const still = useReducedMotion();
  const x = (w: number) => `${((w + 0.5) / weeks) * 100}%`;
  let k = 0;
  return (
    <figure className={s.figure} aria-label={`Rule history for ${customer}`}>
      <div className={s.weeks} aria-hidden>
        {Array.from({ length: weeks }, (_, w) => <span key={w}>{w + 1}</span>)}
      </div>
      {rules.map((r) => {
        const on = r.log.find((l) => l.what === "activated")?.week;
        const off = r.log.find((l) => ["retired", "expired", "superseded"].includes(l.what))?.week;
        return (
          <div className={s.row} key={r.id}>
            <p className={s.rule}><span className="mono">{r.rule}</span></p>
            <div className={s.track}>
              {on !== undefined && (
                <motion.span className={s.live} style={{ left: x(on), right: `calc(100% - ${off !== undefined ? x(off) : "100%"})` }}
                  initial={still ? false : { scaleX: 0 }} animate={{ scaleX: 1 }}
                  transition={{ duration: m.emphasised * 2, ease: m.enter, delay: still ? 0 : 0.25 + k * m.stagger * 3 }} />
              )}
              {r.log.map((l, i) => {
                const look = MARK[l.what] ?? MARK.proposed!;
                const d = (k += 1) * m.stagger * 3;
                return (
                  <motion.span key={i} className={s.mark} style={{ left: x(l.week), background: look.fill, borderColor: look.fill === color.sheet ? color.ink : look.fill }}
                    initial={still ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: m.quick, ease: m.enter, delay: still ? 0 : d }}>
                    <span className={s.tip}>{look.label}, week {l.week + 1}{l.detail ? `: ${l.detail}` : ""}</span>
                  </motion.span>
                );
              })}
            </div>
            <ol className={s.log}>
              {r.log.map((l, i) => <li key={i}><b>Week {l.week + 1}</b> {(MARK[l.what]?.label ?? l.what).toLowerCase()}{l.detail ? `: ${l.detail}` : ""}</li>)}
            </ol>
          </div>
        );
      })}
      <figcaption className={s.caption}>Weeks of work for {customer}. A blue bar is a rule the agent applies; it starts when replay against accepted work supports it and ends when operators keep undoing it.</figcaption>
    </figure>
  );
}
