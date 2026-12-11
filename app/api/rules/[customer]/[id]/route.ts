import { NextResponse } from "next/server";
import { getDemo, view } from "@/features/console/server";

export const dynamic = "force-dynamic";

/** A person approves or rejects a waiting rule. The decision and who made it go into the rule's log. */
export async function POST(req: Request, ctx: { params: Promise<{ customer: string; id: string }> }) {
  const { customer, id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { approve?: boolean; actor?: string };
  if (typeof body.approve !== "boolean" || !body.actor) return NextResponse.json({ error: "send approve (true or false) and actor" }, { status: 400 });
  const d = await getDemo();
  const e = await d.service.decide(customer, id, body.approve, body.actor.slice(0, 80), Math.max(d.week - 1, 0));
  if (!e) return NextResponse.json({ error: "no waiting rule with that id for this customer" }, { status: 404 });
  return NextResponse.json(await view(d));
}
