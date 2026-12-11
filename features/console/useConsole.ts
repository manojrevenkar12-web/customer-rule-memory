"use client";
import { useCallback, useEffect, useState } from "react";
import type { ConsoleView } from "./server";

type State = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: ConsoleView };

export function useConsole() {
  const [s, set] = useState<State>({ state: "loading" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const call = useCallback(async (url: string, body?: unknown) => {
    setBusy(true); setProblem(null);
    try {
      const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? `the server answered ${r.status}`);
      set({ state: "ready", data });
    } catch (e) {
      if (body) setProblem((e as Error).message); else set({ state: "error", message: (e as Error).message });
    } finally { setBusy(false); }
  }, []);
  useEffect(() => { void call("/api/demo"); }, [call]);
  return {
    ...s, busy, problem,
    reload: () => call("/api/demo"),
    nextWeek: () => call("/api/demo", { action: "week" }),
    reset: () => call("/api/demo", { action: "reset" }),
    decide: (customer: string, id: string, approve: boolean) => call(`/api/rules/${customer}/${id}`, { approve, actor: "you, in the console" }),
  };
}
