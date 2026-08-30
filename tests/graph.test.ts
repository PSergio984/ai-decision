import { describe, it, expect } from "vitest";
import { demoWorkflowFixture } from "@/lib/graph/types";
import { getNextNodeId, getEntryNodeId, hasCycle, validateWorkflow, isValidConnection } from "@/lib/graph/helpers";
import type { Workflow } from "@/lib/graph/types";

describe("getNextNodeId", () => {
  it("follows YES edge", () => {
    expect(getNextNodeId(demoWorkflowFixture, "n1", "YES")).toBe("n2");
  });
  it("follows NO edge", () => {
    expect(getNextNodeId(demoWorkflowFixture, "n1", "NO")).toBe("n3");
  });
  it("returns null when no edge", () => {
    expect(getNextNodeId(demoWorkflowFixture, "n2", "YES")).toBeNull();
  });
  it("is case sensitive via YesNo but helper lowercases", () => {
    expect(getNextNodeId(demoWorkflowFixture, "n1", "YES")).toBe("n2");
  });
});

describe("getEntryNodeId", () => {
  it("finds single entry (n1)", () => {
    expect(getEntryNodeId(demoWorkflowFixture)).toBe("n1");
  });
  it("returns null for empty workflow", () => {
    const empty: Workflow = { id: "x", name: "x", schemaVersion: 1, nodes: [], edges: [] };
    expect(getEntryNodeId(empty)).toBeNull();
  });
  it("returns null when multiple entries", () => {
    const w: Workflow = {
      id: "x", name: "x", schemaVersion: 1,
      nodes: [
        { id: "a", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "a" } },
        { id: "b", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "b" } },
      ],
      edges: [],
    };
    expect(getEntryNodeId(w)).toBeNull();
  });
});

describe("hasCycle", () => {
  it("detects no cycle in demo", () => {
    expect(hasCycle(demoWorkflowFixture)).toBe(false);
  });
  it("detects cycle", () => {
    const w: Workflow = {
      id: "x", name: "x", schemaVersion: 1,
      nodes: [
        { id: "a", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "a" } },
        { id: "b", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "b" } },
      ],
      edges: [
        { id: "ab", source: "a", target: "b", sourceHandle: "yes" } as unknown as Workflow["edges"][number],
        { id: "ba", source: "b", target: "a", sourceHandle: "yes" } as unknown as Workflow["edges"][number],
      ],
    };
    expect(hasCycle(w)).toBe(true);
  });
});

describe("validateWorkflow", () => {
  it("validates demo", () => {
    expect(validateWorkflow(demoWorkflowFixture).ok).toBe(true);
  });
  it("rejects wrong schemaVersion", () => {
    const r = validateWorkflow({ ...demoWorkflowFixture, schemaVersion: 2 as unknown as 1 });
    expect(r.ok).toBe(false);
  });
  it("rejects duplicate yes handle", () => {
    const w = structuredClone(demoWorkflowFixture) as Workflow;
    w.edges.push({ id: "dup", source: "n1", target: "n2", sourceHandle: "yes" } as unknown as Workflow["edges"][number]);
    expect(validateWorkflow(w).ok).toBe(false);
  });
  it("rejects missing prompt", () => {
    const w = structuredClone(demoWorkflowFixture) as unknown as Record<string, unknown>;
    (w.nodes as unknown[])[0] = { id: "n1", type: "prompt", position: { x: 0, y: 0 }, data: {} };
    expect(validateWorkflow(w).ok).toBe(false);
  });
});

describe("isValidConnection", () => {
  it("allows new YES where none exists", () => {
    const w: Workflow = { id: "x", name: "x", schemaVersion: 1, nodes: [{ id: "a", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "a" } }, { id: "b", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "b" } }], edges: [] };
    expect(isValidConnection(w, { source: "a", sourceHandle: "yes", target: "b" })).toBe(true);
  });
  it("rejects duplicate handle", () => {
    expect(isValidConnection(demoWorkflowFixture, { source: "n1", sourceHandle: "yes", target: "n2" })).toBe(false);
  });
  it("rejects self-loop", () => {
    expect(isValidConnection(demoWorkflowFixture, { source: "n1", sourceHandle: "yes", target: "n1" })).toBe(false);
  });
});
