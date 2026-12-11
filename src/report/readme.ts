/** Generate README.md and docs/charts/*.svg from results/. Edit docs/README.template.md, never README.md. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export const ORDER = ["no_memory", "manual_config", "notes_memory", "learn_no_replay", "learn_no_scope", "learn_no_staleness", "platform"];
export const LABEL: Record<string, string> = {
  no_memory: "No memory", manual_config: "Rules configured by hand from emails", notes_memory: "Free-text notes in the prompt",
  learn_no_replay: "Learned rules, no replay", learn_no_scope: "Learned rules, no scope narrowing", learn_no_staleness: "Learned rules, never retired",
  platform: "Platform (all of it)",
};
export const NOTE: Record<string, string> = {
  no_memory: "the agent produces the default output every time; operators correct it every time.",
  manual_config: "people read customers' emails and configure the rule by hand a week later (80% of the time). What customers never write down stays manual.",
  notes_memory: "every correction and email becomes a note in the agent's prompt; nothing is typed, checked or removed, and the agent follows a relevant note 75% of the time.",
  platform: "typed rules with scope and provenance, activated only after replay against the customer's accepted work, scope narrowed when replay fails, retired when operators keep undoing them, expired when temporary.",
};
const INK = "#16211d", HI = "#2741c7", BASE = "#d3d9d5", PEOPLE = "#8a5a00";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function bars(rows: [string, number, string][], title: string, fmt: (v: number) => string, w = 780, x0 = 300): string {
  const h = 46 + 30 * rows.length;
  const max = Math.max(...rows.map((r) => r[1])) * 1.18 || 1;
  let body = `<text x="16" y="26" font-size="15" font-weight="600" fill="${INK}">${esc(title)}</text>`;
  rows.forEach(([label, v, tone], k) => {
    const y = 44 + 30 * k, bw = ((w - x0 - 110) * Math.max(v, 0)) / max;
    const col = tone === "lead" ? HI : tone === "base" ? PEOPLE : BASE;
    body += `<text x="${x0 - 10}" y="${y + 15}" font-size="13" text-anchor="end" fill="${INK}" font-weight="${tone === "lead" ? 600 : 400}">${esc(label)}</text>`;
    body += `<rect x="${x0}" y="${y + 3}" width="${Math.max(bw, 1).toFixed(1)}" height="18" rx="3" fill="${col}"/>`;
    body += `<text x="${(x0 + bw + 8).toFixed(1)}" y="${y + 16}" font-size="13" fill="${INK}">${fmt(v)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>\n`;
}

function lines(series: [string, number[], string][], title: string, w = 780, h = 300): string {
  const pad = { l: 48, r: 200, t: 40, b: 34 };
  const n = series[0]![1].length, max = Math.max(...series.flatMap((s) => s[1])) * 1.1;
  const x = (i: number) => pad.l + ((w - pad.l - pad.r) * i) / (n - 1), y = (v: number) => h - pad.b - ((h - pad.t - pad.b) * v) / max;
  let body = `<text x="16" y="24" font-size="15" font-weight="600" fill="${INK}">${esc(title)}</text>`;
  for (let t = 0; t <= max; t += 20) body += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="#e3e7e4"/><text x="${pad.l - 8}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="#5a6661">${t}</text>`;
  for (let i = 0; i < n; i++) body += `<text x="${x(i)}" y="${h - 12}" font-size="11" text-anchor="middle" fill="#5a6661">${i + 1}</text>`;
  series.forEach(([label, vals, col], k) => {
    body += `<polyline fill="none" stroke="${col}" stroke-width="${k === series.length - 1 ? 3 : 2}" points="${vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`;
    body += `<text x="${w - pad.r + 10}" y="${y(vals[n - 1]!) + 4}" font-size="12" fill="${col}">${esc(label)}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="${w}" height="${h}" fill="#ffffff"/>${body}</svg>\n`;
}

const pct = (v: number) => `${Math.round(100 * v)}%`;

export function render(root: string): void {
  const res = resolve(root, "results");
  const split = existsSync(resolve(res, "heldout.json")) ? "heldout" : "dev";
  const r = JSON.parse(readFileSync(resolve(res, `${split}.json`), "utf8"));
  const cl = existsSync(resolve(res, `claims-${split}.json`)) ? JSON.parse(readFileSync(resolve(res, `claims-${split}.json`), "utf8")) : null;
  const D = r.designs, Lt = r.late, X = r.derived, L = D.platform, N = D.no_memory;
  const tone = (k: string) => (k === "platform" ? "lead" : k === "no_memory" ? "base" : "other");
  mkdirSync(resolve(root, "docs/charts"), { recursive: true });
  writeFileSync(resolve(root, "docs/charts/edits.svg"), bars(ORDER.map((k) => [LABEL[k]!, Lt[k].edits_per_100, tone(k)]), "Operator edits per 100 tasks, last four weeks", (v) => v.toFixed(1)));
  writeFileSync(resolve(root, "docs/charts/harm.svg"), bars(ORDER.slice(2).map((k) => [LABEL[k]!, D[k].harm, tone(k)]), "Outputs the memory made wrong (right with no memory)", (v) => String(v)));
  const W = r.weeks_by_design;
  writeFileSync(resolve(root, "docs/charts/weeks.svg"), lines([["No memory", W.no_memory.map((x: any) => x.edits_per_100), "#8a5a00"],
    ["By hand from emails", W.manual_config.map((x: any) => x.edits_per_100), "#9aa39e"], ["Notes in the prompt", W.notes_memory.map((x: any) => x.edits_per_100), "#c2410c"],
    ["Platform", W.platform.map((x: any) => x.edits_per_100), HI]], "Operator edits per 100 tasks, week by week"));
  const row = (k: string) => {
    const x = D[k], l = Lt[k];
    const name = k === "platform" ? `**${LABEL[k]}**` : LABEL[k];
    return `| ${name} | ${l.edits_per_100.toFixed(1)} | ${pct(l.right_first_time)} | ${l.operator_hours.toFixed(0)} | ${x.customer_errors} | ${x.harm} | ${x.never_learned === null ? "–" : `${x.truth_rules - x.never_learned} of ${x.truth_rules}`} |`;
  };
  const findings = cl ? cl.claims.filter((x: any) => !x.holds).map((x: any) => `- ❌ **${x.id}**: ${x.checks.filter((c: any) => !c.ok).map((c: any) => `\`${c.path}\` was ${c.lhs} against ${c.op} ${c.rhs}`).join("; ")}`).join("\n") || "- Every claim held." : "- Not evaluated yet.";
  const vals: Record<string, string | number> = {
    split: split === "heldout" ? "held-out" : "dev",
    run_note: split === "heldout" ? "The held-out customers and weeks were run once, after the claims and the dev results were locked." : "These are dev customers and weeks, used to build and tune; the held-out run has not happened yet.",
    weeks: r.weeks, customers: r.customers, tasks: L.tasks.toLocaleString("en-GB"),
    table: ORDER.map(row).join("\n"),
    claims: cl ? cl.claims.map((x: any) => `- ${x.holds ? "✅" : "❌"} **${x.id}**: ${x.text}`).join("\n") : "Not evaluated yet.",
    held: cl ? `${cl.held} of ${cl.total}` : "–", findings,
    designs: ORDER.map((k) => `- **${LABEL[k]}**: ${NOTE[k] ?? "the platform with this one part changed."}`).join("\n"),
    e_l: Lt.platform.edits_per_100.toFixed(1), e_n: Lt.no_memory.edits_per_100.toFixed(1), e_m: Lt.manual_config.edits_per_100.toFixed(1), e_notes: Lt.notes_memory.edits_per_100.toFixed(1),
    e_cut: pct(X.edit_cut_vs_no_memory), h_cut: pct(X.hours_cut_vs_no_memory), m_cut: pct(X.edit_cut_vs_manual),
    rft_l: pct(Lt.platform.right_first_time), rft_n: pct(Lt.no_memory.right_first_time),
    err_l: L.customer_errors, err_n: N.customer_errors, err_cut: pct(X.errors_cut_vs_no_memory),
    harm_l: L.harm, harm_nr: D.learn_no_replay.harm, harm_notes: D.notes_memory.harm, harm_ns: D.learn_no_staleness.harm,
    learned: `${L.truth_rules - L.never_learned} of ${L.truth_rules}`, never: L.never_learned, lag: L.learn_weeks_median,
    e_ns: Lt.learn_no_scope.edits_per_100.toFixed(1), w0_l: W.platform[0].edits_per_100.toFixed(1), w0_n: W.no_memory[0].edits_per_100.toFixed(1),
    retired: L.statuses.retired ?? 0, narrowed: L.statuses.rejected ?? 0, wrong_active: L.wrong_rules_active, seconds: r.seconds,
  };
  let text = readFileSync(resolve(root, "docs/README.template.md"), "utf8");
  for (const [k, v] of Object.entries(vals)) text = text.split(`{{${k}}}`).join(String(v));
  writeFileSync(resolve(root, "README.md"), text);
}
