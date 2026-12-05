import { NextRequest, NextResponse } from "next/server";
import { runMaintenance } from "@/lib/maintenance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Appelée chaque nuit par Vercel Cron (voir vercel.json). Vercel envoie automatiquement
// "Authorization: Bearer <CRON_SECRET>" quand la variable CRON_SECRET existe.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET non configuré." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await runMaintenance()) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[YTF maintenance]", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
