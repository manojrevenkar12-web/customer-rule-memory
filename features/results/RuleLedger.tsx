"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { Empty } from "@/shared/ui/states";
import { motion as m, statusLook } from "@/shared/tokens";
import type { Example } from "./types";
import s from "./RuleLedger.module.css";

const FILTERS = [["all", "All"], ["active", "Live"], ["candidate", "Waiting for evidence"], ["retired", "Retired"], ["superseded", "Superseded"], ["rejected", "Narrowed"]] as const;

/** Every rule in the sample with its provenance: where it came from, what replay found, what happened to it. */
export function RuleLedger({ examples, names }: { examples: Example[]; names: Record<string, string> }) {
  const [filter, setFilter] = useState<string>("all");
  const [open, setOpen] = useState<string | null>(null);
  const still = useReducedMotion();
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([k]) => [k, k === "all" ? examples.length : examples.filter((e) => e.status === k).length])), [examples]);
  const shown = filter === "all" ? examples : examples.filter((e) => e.status === filter);
  return (
    <div>
      <div className={s.filters} role="group" aria-label="Filter rules by status">
        {FILTERS.map(([k, label]) => (
          <button key={k} aria-pressed={filter === k} className={s.filter} onClick={() => { setFilter(k); setOpen(null); }}>
            {label} <span className={s.count}>{counts[k]}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="No rules with this status in the sample" detail="Pick another status, or show all rules." action={{ label: "Show all rules", onClick: () => setFilter("all") }} />
      ) : (
        <ul className={s.list}>
          {shown.map((e) => {
            const look = statusLook[e.status] ?? statusLook.candidate!;
            const isOpen = open === e.id;
            return (
              <li key={e.id} className={s.item}>
                <button className={s.head} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                  <span className={s.customer}>{names[e.customer] ?? e.customer}</span>
                  <span className={`mono ${s.rule}`}>{e.rule}</span>
                  <span className={s.status} style={{ color: look.fg, background: look.bg }}>{look.label}</span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div className={s.body} initial={still ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={still ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: m.standard, ease: m.move }}>
                      <div className={s.inner}>
                        <p><b>Evidence</b> {e.sources.map((x) => `${x.type} ${x.id} (week ${x.week + 1})`).join(", ")}</p>
                        {e.replay && <p><b>Last replay</b> explained {e.replay.explains} accepted outputs, broke {e.replay.breaks}, precision {Math.round(e.replay.precision * 100)}%</p>}
                        <ol>{e.log.map((l, i) => <li key={i}><b>Week {l.week + 1}</b> {l.what}{l.detail ? `: ${l.detail}` : ""}</li>)}</ol>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
