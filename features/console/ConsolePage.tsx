"use client";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Empty, ErrorState, Loading } from "@/shared/ui/states";
import { motion as m, statusLook } from "@/shared/tokens";
import { pct } from "@/shared/format";
import { useConsole } from "./useConsole";
import s from "./ConsolePage.module.css";

const ORDER = ["active", "candidate", "retired", "superseded", "rejected"];

export function ConsolePage() {
  const c = useConsole();
  const still = useReducedMotion();
  const [pick, setPick] = useState(0);
  if (c.state === "loading") return <Loading lines={5} label="Loading the memory console" />;
  if (c.state === "error") return <ErrorState title="The console could not reach the memory service" detail={c.message} onRetry={c.reload} />;
  const d = c.data;
  const cust = d.customers[pick] ?? d.customers[0];
  const last = d.log.at(-1);
  const done = d.week >= d.weeks;
  return (
    <>
      <h1 className={s.title}>Memory console</h1>
      <p className={s.intro}>Six simulated shippers. Each week the agent produces their delivery appointments and invoices with the rules that are live,
        operators correct what is wrong, and the memory proposes, checks, activates and retires rules. You can approve or reject a waiting rule yourself.</p>

      <div className={s.bar}>
        <button className={s.primary} onClick={c.nextWeek} disabled={c.busy || done}>{done ? "All weeks have run" : `Run week ${d.week + 1} of ${d.weeks}`}</button>
        <button className={s.secondary} onClick={c.reset} disabled={c.busy || d.week === 0}>Start again</button>
        <p className={s.status} aria-live="polite">
          {c.busy ? "Working…" : last ? `Week ${last.week + 1}: ${last.tasks} tasks, ${last.edits} operator edits, ${pct(last.rightFirst / Math.max(last.tasks, 1))} right first time. ${last.activated.length} rules went live, ${last.retired.length} retired.` : "Nothing has run yet."}
        </p>
      </div>
      {c.problem && <ErrorState title="That did not work" detail={c.problem} />}

      {d.log.length > 0 && (
        <ol className={s.weeks} aria-label="Edits per week">
          {d.log.map((r) => (
            <li key={r.week} title={`Week ${r.week + 1}: ${r.edits} edits on ${r.tasks} tasks`}>
              <motion.span className={s.col} initial={still ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: m.standard, ease: m.enter }}
                style={{ height: `${Math.round((100 * r.edits) / Math.max(r.tasks, 1))}%` }} />
              <span className={s.wk}>{r.week + 1}</span>
            </li>
          ))}
        </ol>
      )}

      <div className={s.tabs} role="tablist" aria-label="Shippers">
        {d.customers.map((x, i) => (
          <button key={x.id} role="tab" aria-selected={i === pick} className={s.tab} onClick={() => setPick(i)}>
            {x.name} <span className={s.n}>{x.entries.filter((e) => e.status === "active").length} live</span>
          </button>
        ))}
      </div>

      {!cust || cust.entries.length === 0 ? (
        <Empty title={d.week === 0 ? "No rules yet" : "No rules for this shipper yet"}
          detail={d.week === 0 ? "Rules come from operators' edits and customers' emails. Run the first week to see them." : "Nothing this shipper's operators corrected has suggested a rule so far."}
          action={done ? undefined : { label: `Run week ${d.week + 1}`, onClick: c.nextWeek }} />
      ) : (
        <LayoutGroup>
          <ul className={s.rules}>
            <AnimatePresence initial={false}>
              {[...cust.entries].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)).map((e) => {
                const look = statusLook[e.status] ?? statusLook.candidate!;
                return (
                  <motion.li key={e.id} layout={!still} className={s.rule} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    transition={{ duration: m.standard, ease: m.move }}>
                    <div className={s.ruleHead}>
                      <span className="mono">{e.rule}</span>
                      <span className={s.pill} style={{ color: look.fg, background: look.bg }}>{look.label}</span>
                    </div>
                    <p className={s.meta}>
                      {e.sources} piece{e.sources === 1 ? "" : "s"} of evidence
                      {e.replay ? `; replay explained ${e.replay.explains}, broke ${e.replay.breaks}` : ""}
                      {e.log.at(-1) ? `; week ${e.log.at(-1)!.week + 1} ${e.log.at(-1)!.what}${e.log.at(-1)!.detail ? `: ${e.log.at(-1)!.detail}` : ""}` : ""}
                    </p>
                    {e.status === "candidate" && (
                      <div className={s.actions}>
                        <button className={s.secondary} disabled={c.busy} onClick={() => c.decide(cust.id, e.id, true)}>Make live now</button>
                        <button className={s.link} disabled={c.busy} onClick={() => c.decide(cust.id, e.id, false)}>Reject</button>
                      </div>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </LayoutGroup>
      )}
    </>
  );
}
