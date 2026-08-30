import { describe, it, expect, beforeEach } from "vitest";
import { demoWorkflowFixture } from "@/lib/graph/types";
import { saveWorkflow, loadWorkflow, listWorkflows, deleteWorkflow, exportWorkflowJson, importWorkflowJson, loadCurrentWorkflow } from "@/lib/graph/persistence";

beforeEach(() => localStorage.clear());

describe("persistence", () => {
  it("saves and loads", () => {
    const saved = saveWorkflow(demoWorkflowFixture);
    expect(loadWorkflow(saved.id)?.id).toBe(saved.id);
    expect(loadCurrentWorkflow()?.id).toBe(saved.id);
  });
  it("lists workflows sorted", () => {
    // saveWorkflow stamps updatedAt to now, so we set explicit timestamps via direct localStorage to test sorting
    const a = { ...demoWorkflowFixture, id: "a", name: "A", updatedAt: "2024-01-01T00:00:00.000Z", createdAt: "2024-01-01T00:00:00.000Z" } as typeof demoWorkflowFixture;
    const b = { ...demoWorkflowFixture, id: "b", name: "B", updatedAt: "2024-01-02T00:00:00.000Z", createdAt: "2024-01-02T00:00:00.000Z" } as typeof demoWorkflowFixture;
    localStorage.setItem("wf:a", JSON.stringify(a));
    localStorage.setItem("wf:b", JSON.stringify(b));
    const list = listWorkflows();
    expect(list[0].id).toBe("b");
    expect(list).toHaveLength(2);
  });
  it("deletes", () => {
    saveWorkflow(demoWorkflowFixture);
    deleteWorkflow(demoWorkflowFixture.id);
    expect(loadWorkflow(demoWorkflowFixture.id)).toBeNull();
  });
  it("exports and imports round-trip", () => {
    const json = exportWorkflowJson(demoWorkflowFixture);
    const res = importWorkflowJson(json);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.workflow.id).toBe(demoWorkflowFixture.id);
  });
  it("rejects bad import (wrong schemaVersion)", () => {
    const bad = JSON.stringify({ ...demoWorkflowFixture, schemaVersion: 2 });
    expect(importWorkflowJson(bad).ok).toBe(false);
  });
  it("rejects duplicate handle on import", () => {
    const w = structuredClone(demoWorkflowFixture);
    w.edges.push({ id: "dup", source: "n1", target: "n2", sourceHandle: "yes" } as unknown as typeof w.edges[number]);
    expect(importWorkflowJson(JSON.stringify(w)).ok).toBe(false);
  });
});
