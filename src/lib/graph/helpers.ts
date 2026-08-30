import type { Workflow, YesNo } from "./types";

export function getNextNodeId(workflow: Workflow, currentId: string, answer: YesNo): string | null {
  const handle = answer.toLowerCase() as "yes" | "no";
  const edge = workflow.edges.find((e) => e.source === currentId && e.sourceHandle === handle);
  return edge ? edge.target : null;
}

export function getEntryNodeId(workflow: Workflow): string | null {
  const targets = new Set(workflow.edges.map((e) => e.target));
  const entries = workflow.nodes.filter((n) => !targets.has(n.id));
  return entries.length === 1 ? entries[0].id : null;
}

export function hasCycle(workflow: Workflow): boolean {
  // DFS from entry; if we can revisit via edges, cycle exists. Also check any cycle regardless of entry.
  const adj = new Map<string, string[]>();
  for (const n of workflow.nodes) adj.set(n.id, []);
  for (const e of workflow.edges) {
    const list = adj.get(e.source);
    if (list) list.push(e.target);
  }
  const visited = new Set<string>();
  const stack = new Set<string>();
  function dfs(id: string): boolean {
    visited.add(id);
    stack.add(id);
    for (const nb of adj.get(id) ?? []) {
      if (!visited.has(nb)) {
        if (dfs(nb)) return true;
      } else if (stack.has(nb)) {
        return true;
      }
    }
    stack.delete(id);
    return false;
  }
  for (const n of workflow.nodes) {
    if (!visited.has(n.id)) if (dfs(n.id)) return true;
  }
  return false;
}

export function validateWorkflow(raw: unknown):
  | { ok: true; workflow: Workflow }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "not an object" };
  const w = raw as Record<string, unknown>;
  if (w.schemaVersion !== 1) return { ok: false, error: `unsupported schemaVersion ${String(w.schemaVersion)} (expected 1)` };
  if (!Array.isArray(w.nodes)) return { ok: false, error: "missing nodes[]" };
  if (!Array.isArray(w.edges)) return { ok: false, error: "missing edges[]" };
  for (const n of w.nodes as unknown[]) {
    const node = n as Record<string, unknown>;
    if (typeof node.id !== "string" || typeof (node.data as Record<string, unknown>)?.prompt !== "string") {
      return { ok: false, error: `bad node ${String(node.id)}` };
    }
  }
  for (const e of w.edges as unknown[]) {
    const edge = e as Record<string, unknown>;
    if (!["yes", "no"].includes(String(edge.sourceHandle)) || typeof edge.source !== "string" || typeof edge.target !== "string") {
      return { ok: false, error: `bad edge ${String(edge.id)}: sourceHandle must be yes/no` };
    }
  }
  // max 1 YES + 1 NO per source
  const counts = new Map<string, Set<string>>();
  for (const e of w.edges as Array<Record<string, unknown>>) {
    const src = String(e.source);
    const h = String(e.sourceHandle);
    const s = counts.get(src) ?? new Set<string>();
    if (s.has(h)) return { ok: false, error: `duplicate ${h} from ${src}` };
    s.add(h);
    counts.set(src, s);
  }
  return { ok: true, workflow: raw as Workflow };
}

export function isValidConnection(
  workflow: Workflow,
  params: { source: string; sourceHandle: string | null | undefined; target: string }
): boolean {
  if (!params.source || !params.target) return false;
  if (params.source === params.target) return false;
  if (params.sourceHandle !== "yes" && params.sourceHandle !== "no") return false;
  const exists = workflow.edges.some((e) => e.source === params.source && e.sourceHandle === params.sourceHandle);
  if (exists) return false;
  return true;
}
