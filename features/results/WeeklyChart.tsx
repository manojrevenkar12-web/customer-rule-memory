"use client";
import { useState } from "react";
import { color } from "@/shared/tokens";
import { one } from "@/shared/format";
import type { Results } from "./types";
import s from "./WeeklyChart.module.css";

export const SERIES = [
  { id: "no_memory", label: "No memory", stroke: color.people, dash: "" },
  { id: "manual_config", label: "Configured by hand", stroke: color.quiet, dash: "6 4" },
  { id: "notes_memory", label: "Notes in the prompt", stroke: color.harm, dash: "2 3" },
  { id: "platform", label: "Rule memory", stroke: color.signal, dash: "" },
] as const;

const W = 760, H = 300, P = { l: 40, r: 150, t: 16, b: 30 };

/** Operator edits per 100 tasks, week by week, one line per design; hover shows every value for that week. */
export function WeeklyChart({ weekly }: { weekly: Results["weekly"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = weekly.length;
  const max = Math.ceil(Math.max(...weekly.flatMap((w) => SERIES.map((x) => w[x.id]?.edits_per_100 ?? 0))) / 20) * 20;
  const x = (i: number) => P.l + ((W - P.l - P.r) * i) / Math.max(n - 1, 1);
  const y = (v: number) => H - P.b - ((H - P.t - P.b) * v) / max;
  const ticks = Array.from({ length: max / 20 + 1 }, (_, i) => i * 20);
  const at = hover ?? n - 1;
  return (
    <figure className={s.figure}>
      <ul className={s.legend} aria-label="Legend">
        {SERIES.map((x) => <li key={x.id}><svg width="22" height="8" aria-hidden><line x1="0" x2="22" y1="4" y2="4" stroke={x.stroke} strokeWidth="2" strokeDasharray={x.dash} /></svg>{x.label}</li>)}
      </ul>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="Operator edits per 100 tasks by week, for four designs"
        onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke={color.rule} /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" className={s.tick}>{t}</text></g>
        ))}
        {weekly.map((w, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className={s.tick}>{w.week + 1}</text>)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke={color.inkSoft} strokeDasharray="2 3" />}
        {SERIES.map((sr) => (
          <g key={sr.id}>
            <polyline fill="none" stroke={sr.stroke} strokeWidth={sr.id === "platform" ? 2.5 : 2} strokeDasharray={sr.dash} strokeLinejoin="round"
              points={weekly.map((w, i) => `${x(i)},${y(w[sr.id]?.edits_per_100 ?? 0)}`).join(" ")} />
            <circle cx={x(at)} cy={y(weekly[at]![sr.id]?.edits_per_100 ?? 0)} r="4" fill={sr.stroke} stroke={color.sheet} strokeWidth="2" />
            <text x={W - P.r + 10} y={y(weekly[n - 1]![sr.id]?.edits_per_100 ?? 0) + 4} className={s.end}>{sr.label}</text>
          </g>
        ))}
        {weekly.map((_, i) => (
          <rect key={i} x={x(i) - (W - P.l - P.r) / (2 * (n - 1))} y={P.t} width={(W - P.l - P.r) / (n - 1)} height={H - P.t - P.b}
            fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      <div className={s.readout} aria-live="polite">
        <b>Week {at + 1}</b>
        {SERIES.map((sr) => <span key={sr.id}>{sr.label} <b>{one(weekly[at]![sr.id]?.edits_per_100 ?? 0)}</b></span>)}
      </div>
    </figure>
  );
}
