import { int, one, pct } from "@/shared/format";
import type { Design } from "./types";
import s from "./DesignsTable.module.css";

export function DesignsTable({ designs, lead }: { designs: Design[]; lead: string }) {
  return (
    <div className={s.wrap}>
      <table>
        <thead>
          <tr>
            <th>Design</th>
            <th className="num">Edits per 100 tasks, last 4 weeks</th>
            <th className="num">Right first time, last 4 weeks</th>
            <th className="num">Operator hours, last 4 weeks</th>
            <th className="num">Wrong outputs sent</th>
            <th className="num">Made wrong by memory</th>
            <th className="num">Rules learned</th>
          </tr>
        </thead>
        <tbody>
          {designs.map((d) => (
            <tr key={d.id} className={d.id === lead ? s.lead : undefined}>
              <td><span className={s.name}>{d.label}</span><span className={s.note}>{d.note}</span></td>
              <td className="num">{one(d.late.edits_per_100)}</td>
              <td className="num">{pct(d.late.right_first_time)}</td>
              <td className="num">{int(d.late.operator_hours)}</td>
              <td className="num">{int(d.customer_errors)}</td>
              <td className="num">{int(d.harm)}</td>
              <td className="num">{d.truth_rules ? `${d.truth_rules - (d.never_learned ?? 0)} of ${d.truth_rules}` : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
