import { NextResponse } from "next/server";
import { getDemo, view } from "@/features/console/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await view(await getDemo()));
}

/** {"action": "week"} runs the next week of work through the memory; {"action": "reset"} starts again. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "reset") return NextResponse.json(await view(await getDemo(true)));
  if (body.action !== "week") return NextResponse.json({ error: "action must be week or reset" }, { status: 400 });
  const d = await getDemo();
  if (d.week >= d.w.weeks) return NextResponse.json({ error: "all weeks have run; reset to start again" }, { status: 409 });
  await d.runWeek();
  return NextResponse.json(await view(d));
}
