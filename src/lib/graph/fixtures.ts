import type { Workflow } from "./types";
import { demoWorkflowFixture } from "./types";

// Re-export for convenience plus additional fixtures
export { demoWorkflowFixture };

export const linearWorkflowFixture: Workflow = {
  id: "wf-linear-001",
  name: "Linear Chain",
  schemaVersion: 1,
  nodes: [
    { id: "a", type: "prompt", position: { x: 0, y: 0 }, data: { prompt: "Is step 1 ok?", label: "A" } },
    { id: "b", type: "prompt", position: { x: 200, y: 0 }, data: { prompt: "Is step 2 ok?", label: "B" } },
    { id: "c", type: "prompt", position: { x: 400, y: 0 }, data: { prompt: "Final node", label: "C" } },
  ],
  edges: [
    { id: "a-yes", source: "a", target: "b", sourceHandle: "yes", label: "YES", data: { edgeType: "YES" } },
    { id: "b-yes", source: "b", target: "c", sourceHandle: "yes", label: "YES", data: { edgeType: "YES" } },
  ],
};

export const emptyWorkflowFixture: Workflow = {
  id: "wf-empty",
  name: "Empty",
  schemaVersion: 1,
  nodes: [],
  edges: [],
};
