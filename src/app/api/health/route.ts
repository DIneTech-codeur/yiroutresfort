import { db } from "@/db";
import { sql } from "drizzle-orm";
import { demoEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, demo: demoEnabled() });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
