import { NextResponse } from "next/server";

// Minimal polling stub — in real Inngest Cloud you'd query Inngest API.
// For local mock we just return running → completed via the runStore in POST.
// This file proxies to Inngest dev server if available.

export async function GET(_req: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  // Try to fetch from Inngest dev server (8288) — if not running, return not found
  try {
    const base = process.env.INNGEST_BASE_URL ?? "http://localhost:8288";
    const res = await fetch(`${base}/v1/runs/${runId}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // dev server not running
  }
  // Fallback: unknown runId
  return NextResponse.json({ status: "unknown", runId, visited: [], error: "dev server not running — use POST fallback mock" }, { status: 200 });
}
