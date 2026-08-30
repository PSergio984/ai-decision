import type { Workflow } from "./types";
import { validateWorkflow } from "./helpers";

const CURRENT_KEY = "wf:current";
const CURRENT_DIRTY = "wf:current:dirty";

export function workflowKey(id: string) {
  return `wf:${id}`;
}

export function saveWorkflow(workflow: Workflow) {
  const now = new Date().toISOString();
  const withTime: Workflow = { ...workflow, updatedAt: now, createdAt: workflow.createdAt ?? now };
  localStorage.setItem(workflowKey(withTime.id), JSON.stringify(withTime));
  localStorage.setItem(CURRENT_KEY, withTime.id);
  localStorage.removeItem(CURRENT_DIRTY);
  return withTime;
}

export function saveCurrentDraft(workflow: Workflow) {
  localStorage.setItem(workflowKey(workflow.id), JSON.stringify(workflow));
  localStorage.setItem(CURRENT_KEY, workflow.id);
  localStorage.setItem(CURRENT_DIRTY, "1");
}

export function loadWorkflow(id: string): Workflow | null {
  const raw = localStorage.getItem(workflowKey(id));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const v = validateWorkflow(parsed);
    if (!v.ok) return null;
    return v.workflow;
  } catch {
    return null;
  }
}

export function loadCurrentId(): string | null {
  return localStorage.getItem(CURRENT_KEY);
}

export function loadCurrentWorkflow(): Workflow | null {
  const id = loadCurrentId();
  if (!id) return null;
  return loadWorkflow(id);
}

export function listWorkflows(): Workflow[] {
  const out: Workflow[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith("wf:") || key === CURRENT_KEY || key === CURRENT_DIRTY) continue;
    const wf = loadWorkflow(key.slice(3));
    if (wf) out.push(wf);
  }
  return out.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}

export function deleteWorkflow(id: string) {
  localStorage.removeItem(workflowKey(id));
  if (loadCurrentId() === id) localStorage.removeItem(CURRENT_KEY);
}

export function exportWorkflowJson(workflow: Workflow): string {
  return JSON.stringify(workflow, null, 2);
}

export function importWorkflowJson(json: string): { ok: true; workflow: Workflow } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(json);
    const v = validateWorkflow(parsed);
    if (!v.ok) return { ok: false, error: v.error };
    return { ok: true, workflow: v.workflow };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "invalid JSON" };
  }
}
