import type { Node, Edge } from "@xyflow/react";

export type YesNo = "YES" | "NO";

export type PromptNodeData = {
  prompt: string;
  label?: string;
};

export type PromptNode = Node<PromptNodeData, "prompt">;

export type YesNoEdge = Edge<{ edgeType: YesNo }>;

export type Workflow = {
  id: string;
  name: string;
  nodes: PromptNode[];
  edges: YesNoEdge[];
  viewport?: { x: number; y: number; zoom: number };
  schemaVersion: 1;
  createdAt?: string;
  updatedAt?: string;
};

export type ExecutionState = Record<string, "idle" | "running" | "success" | "error">;
export type ExecutionAnswers = Record<string, YesNo>;
export type ExecutionLogs = Array<{
  nodeId: string;
  prompt: string;
  answer: YesNo;
  startedAt: string;
  durationMs: number;
}>;

// Fixture for tests and downstream tickets
export const demoWorkflowFixture: Workflow = {
  id: "wf-demo-001",
  name: "Support vs Sales",
  schemaVersion: 1,
  viewport: { x: 0, y: 0, zoom: 1 },
  nodes: [
    {
      id: "n1",
      type: "prompt",
      position: { x: 100, y: 100 },
      data: { prompt: "Is this a support request?", label: "Decision 1" },
    },
    {
      id: "n2",
      type: "prompt",
      position: { x: 400, y: 40 },
      data: { prompt: "Support Node: route to support queue", label: "Support" },
    },
    {
      id: "n3",
      type: "prompt",
      position: { x: 400, y: 160 },
      data: { prompt: "Sales Node: route to sales queue", label: "Sales" },
    },
  ],
  edges: [
    {
      id: "e1-yes",
      source: "n1",
      target: "n2",
      sourceHandle: "yes",
      label: "YES",
      data: { edgeType: "YES" },
      style: { stroke: "#16a34a" },
    },
    {
      id: "e1-no",
      source: "n1",
      target: "n3",
      sourceHandle: "no",
      label: "NO",
      data: { edgeType: "NO" },
      style: { stroke: "#dc2626" },
    },
  ],
};
