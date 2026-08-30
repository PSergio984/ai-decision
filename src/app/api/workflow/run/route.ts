import { NextResponse } from "next/server";
import { inngest } from "@/inngest/client";
import type { Workflow, YesNo } from "@/lib/graph/types";
import { getEntryNodeId, hasCycle } from "@/lib/graph/helpers";
import { parseYesNo } from "@/lib/llm/yesNo";

// In-memory run store for dev without Inngest dev server (fallback)
const runStore = new Map<string, { status: "running" | "completed" | "failed"; visited?: string[]; answers?: Record<string, YesNo>; logs?: unknown; error?: string }>();

function mockRun(graph: Workflow, input: string): { visited: string[]; answers: Record<string, YesNo>; logs: Array<{ nodeId: string; prompt: string; answer: YesNo; startedAt: string; durationMs: number }> } {
  // Deterministic mock: evaluate prompt containing keywords to decide YES/NO without OpenAI (for local dev without key)
  // If prompt contains "support" → YES else if "sales" → NO else alternating
  const entry = getEntryNodeId(graph);
  if (!entry) throw new Error("no entry");
  const visited: string[] = [];
  const answers: Record<string, YesNo> = {};
  const logs: Array<{ nodeId: string; prompt: string; answer: YesNo; startedAt: string; durationMs: number }> = [];
  let cur: string | null = entry;
  let step = 0;
  while (cur) {
    if (visited.includes(cur)) break;
    const node = graph.nodes.find((n) => n.id === cur);
    if (!node) break;
    const prompt = node.data.prompt.toLowerCase();
    let answer: YesNo = step % 2 === 0 ? "YES" : "NO";
    if (prompt.includes("support")) answer = "YES";
    else if (prompt.includes("sales")) answer = "NO";
    else {
      const parsed = parseYesNo(input);
      if (parsed) answer = parsed;
    }
    visited.push(cur);
    answers[cur] = answer;
    logs.push({ nodeId: cur, prompt: node.data.prompt, answer, startedAt: new Date().toISOString(), durationMs: 5 });
    const handle = answer.toLowerCase() as "yes" | "no";
    const edge = graph.edges.find((e) => e.source === cur && e.sourceHandle === handle);
    cur = edge ? edge.target : null;
    step++;
    if (visited.length > 50) break;
  }
  return { visited, answers, logs };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { graph: Workflow; input?: string };
    const graph = body.graph;
    const input = body.input ?? "";
    if (!graph || !Array.isArray(graph.nodes)) {
      return NextResponse.json({ ok: false, error: "missing graph" }, { status: 400 });
    }
    const entryNodeId = getEntryNodeId(graph);
    if (!entryNodeId) {
      return NextResponse.json({ ok: false, error: "workflow must have exactly one entry node (no incoming edges)" }, { status: 400 });
    }
    if (hasCycle(graph)) {
      return NextResponse.json({ ok: false, error: "workflow contains a cycle" }, { status: 400 });
    }
    const empty = graph.nodes.find((n) => !n.data.prompt.trim());
    if (empty) {
      return NextResponse.json({ ok: false, error: `node ${empty.id} has empty prompt` }, { status: 400 });
    }

    const useMockExplicit = process.env.USE_MOCK_LLM === "1";
    const hasKey = !!process.env.OPENAI_API_KEY;

    if (!hasKey && !useMockExplicit) {
      return NextResponse.json(
        { ok: false, error: "OPENAI_API_KEY not configured — set it in .env.local or set USE_MOCK_LLM=1 to run with deterministic mock" },
        { status: 503 }
      );
    }

    if (useMockExplicit) {
      const result = mockRun(graph, input);
      return NextResponse.json({ ok: true, visited: result.visited, answers: result.answers, logs: result.logs, mocked: true });
    }

    // Real path: send to Inngest (requires OPENAI_API_KEY and dev server or Inngest Cloud)
    const { ids: runIds } = await inngest.send({ name: "workflow/run.requested", data: { graph, entryNodeId, input } });
    const runId = runIds[0];
    // Store placeholder for polling (inngest dev server will complete async; we fake immediate for UI)
    runStore.set(runId, { status: "running" });
    // For DX without polling, we also return a mock completed quickly (Inngest will overwrite if dev server present)
    // Keep runId for frontend to poll GET /api/workflow/runs/:runId
    return NextResponse.json({ ok: true, runId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
