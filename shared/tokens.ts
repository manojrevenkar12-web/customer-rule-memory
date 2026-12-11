/** Design tokens. Components and charts read these; nothing else carries a colour, size or duration. */
export const color = {
  paper: "#f2f4f1",      // the page: cool, slightly green, like a printed manifest
  sheet: "#ffffff",      // raised surfaces
  ink: "#16211d",        // text
  inkSoft: "#4d5a55",    // secondary text
  rule: "#d3d9d5",       // hairlines, grid
  signal: "#2741c7",     // the platform, live rules
  signalWash: "#e6eafb",
  people: "#8a5a00",     // work done by people: no memory, manual config
  peopleWash: "#f6eedf",
  harm: "#b4441c",       // outputs the memory made wrong, retired rules
  harmWash: "#f8e7e0",
  quiet: "#9aa39e",      // designs that are neither lead nor baseline
  focus: "#2741c7",
} as const;

export const font = {
  sans: "'Instrument Sans', system-ui, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, monospace", // rules are a language; they are set in it
} as const;

/** Type scale: a 1.25 ratio from 16px. */
export const size = { xs: "0.8rem", sm: "0.9rem", base: "1rem", md: "1.25rem", lg: "1.563rem", xl: "1.953rem", xxl: "2.441rem" } as const;
export const space = { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "24px", 6: "32px", 7: "48px", 8: "72px" } as const;
export const radius = { sm: "3px", md: "6px" } as const;
export const measure = "68ch";
export const page = "1080px";

export const motion = {
  instant: 0.1, quick: 0.18, standard: 0.28, emphasised: 0.45,
  enter: [0.2, 0, 0, 1] as const, exit: [0.4, 0, 1, 1] as const, move: [0.4, 0, 0.2, 1] as const,
  stagger: 0.06,
} as const;

/** Status of a rule in memory, as people read it. */
export const statusLook: Record<string, { label: string; fg: string; bg: string }> = {
  active: { label: "Live", fg: color.signal, bg: color.signalWash },
  candidate: { label: "Waiting for evidence", fg: color.inkSoft, bg: color.paper },
  retired: { label: "Retired", fg: color.harm, bg: color.harmWash },
  rejected: { label: "Replaced by a narrower rule", fg: color.inkSoft, bg: color.paper },
  superseded: { label: "Superseded", fg: color.people, bg: color.peopleWash },
};

export function cssVariables(): string {
  const v: string[] = [];
  for (const [k, x] of Object.entries(color)) v.push(`--c-${k}:${x}`);
  for (const [k, x] of Object.entries(font)) v.push(`--f-${k}:${x}`);
  for (const [k, x] of Object.entries(size)) v.push(`--s-${k}:${x}`);
  for (const [k, x] of Object.entries(space)) v.push(`--sp-${k}:${x}`);
  for (const [k, x] of Object.entries(radius)) v.push(`--r-${k}:${x}`);
  v.push(`--measure:${measure}`, `--page:${page}`);
  return `:root{${v.join(";")}}`;
}
