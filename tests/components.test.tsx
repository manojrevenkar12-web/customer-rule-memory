import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResultsPage } from "../features/results/ResultsPage";
import { RuleLedger } from "../features/results/RuleLedger";
import { pickStory } from "../features/results/story";
import type { Example, Results } from "../features/results/types";

const data = JSON.parse(readFileSync(resolve(__dirname, "../public/data/results.json"), "utf8")) as Results;
const ex = (id: string, status: string, log: Example["log"], customer = "c1"): Example => ({ id, customer, rule: `rule ${id}`, status, sources: [{ type: "email", id: "e", week: 0 }], log });

afterEach(() => vi.unstubAllGlobals());

describe("results page", () => {
  it("shows loading, then the study", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(data))));
    render(<ResultsPage />);
    expect(screen.getByRole("status", { name: "Loading study results" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toBeTruthy());
    expect(screen.getByText(new RegExp(`${data.held} of ${data.total} pre-registered claims held`))).toBeTruthy();
  });

  it("explains a failed load and retries", async () => {
    const f = vi.fn(async () => new Response("nope", { status: 404 }));
    vi.stubGlobal("fetch", f);
    render(<ResultsPage />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/did not load/));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });

  it("says what to run when there are no results", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...data, designs: [] }))));
    render(<ResultsPage />);
    await waitFor(() => expect(screen.getByText("No study results yet")).toBeTruthy());
  });
});

describe("rule ledger", () => {
  const rows = [ex("a", "active", [{ week: 0, what: "proposed" }, { week: 1, what: "activated", detail: "replay: 2 of 2" }]), ex("b", "retired", [{ week: 0, what: "proposed" }])];
  it("filters by status and shows an empty state with a way back", () => {
    render(<RuleLedger examples={rows} names={{ c1: "Kestrel Living" }} />);
    fireEvent.click(screen.getByRole("button", { name: /^Retired/ }));
    expect(screen.queryByText("rule a")).toBeNull();
    expect(screen.getByText("rule b")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Superseded/ }));
    expect(screen.getByText("No rules with this status in the sample")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show all rules" }));
    expect(screen.getByText("rule a")).toBeTruthy();
  });
  it("opens a rule's history", () => {
    render(<RuleLedger examples={rows} names={{}} />);
    const head = screen.getByText("rule a").closest("button")!;
    fireEvent.click(head);
    expect(head.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/replay: 2 of 2/)).toBeTruthy();
  });
});

describe("hero story", () => {
  it("prefers a retired rule and the rule that replaced it", () => {
    const old = ex("old", "retired", [{ week: 1, what: "activated" }, { week: 5, what: "retired" }]);
    const next = ex("new", "active", [{ week: 6, what: "activated" }]);
    expect(pickStory([ex("x", "active", [{ week: 0, what: "activated" }]), old, next]).map((e) => e.id)).toEqual(["old", "new"]);
  });
  it("falls back to the longest history, or nothing", () => {
    expect(pickStory([ex("x", "active", [{ week: 0, what: "proposed" }]), ex("y", "active", [{ week: 0, what: "proposed" }, { week: 1, what: "activated" }])])[0]!.id).toBe("y");
    expect(pickStory([])).toEqual([]);
  });
});
