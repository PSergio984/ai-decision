import { inngest } from "../client";
import { NonRetriableError } from "inngest";
import type { Workflow, YesNo } from "@/lib/graph/types";
import { getNextNodeId, getEntryNodeId } from "@/lib/graph/helpers";
import { callOpenAIStrictYesNo, YesNoParseError } from "@/lib/llm/yesNo";

type RunEvent = {
  name: "workflow/run.requested";
  data: { graph: Workflow; entryNodeId: string; input: string };
};

export default inngest.createFunction(
  { id: "run-workflow", retries: 3 },
  { event: "workflow/run.requested" },
  async ({ event, step }) => {
    const { graph, entryNodeId, input } = (event.data as RunEvent["data"]);
    if (!graph || !graph.nodes) throw new NonRetriableError("missing graph");
    if (!entryNodeId) throw new NonRetriableError("missing entryNodeId");

    const visited: string[] = [];
    const answers: Record<string, YesNo> = {};
    const logs: Array<{ nodeId: string; prompt: string; answer: YesNo; startedAt: string; durationMs: number }> = [];

    let currentId: string | null = entryNodeId;

    // Validate entry exists
    if (!graph.nodes.find((n) => n.id === currentId)) {
      throw new NonRetriableError(`entry node ${currentId} not found`);
    }

    while (currentId) {
      if (visited.includes(currentId)) throw new NonRetriableError(`cycle detected at ${currentId}`);
      const node = graph.nodes.find((n) => n.id === currentId);
      if (!node) throw new NonRetriableError(`missing node ${currentId}`);

      const startedAt = new Date().toISOString();
      const t0 = Date.now();

      const nodeIdForStep = currentId as string;
      const answer = await step.run(`evaluate-${nodeIdForStep}`, async () => {
        try {
          const raw = await callOpenAIStrictYesNo(nodeIdForStep, node.data.prompt, input ?? "");
          if (raw !== "YES" && raw !== "NO") throw new Error(`LLM returned non-binary: ${raw}`);
          return raw;
        } catch (err) {
          if (err instanceof YesNoParseError) throw new NonRetriableError(err.message, { cause: err });
          throw err;
        }
      });

      const durationMs = Date.now() - t0;
      visited.push(currentId);
      answers[currentId] = answer as YesNo;
      logs.push({ nodeId: currentId, prompt: node.data.prompt, answer: answer as YesNo, startedAt, durationMs });

      const next = getNextNodeId(graph, currentId as string, answer as YesNo);
      if (!next) break; // terminal
      currentId = next;

      if (visited.length > 50) throw new NonRetriableError("max steps 50 exceeded — possible cycle");
    }

    return { visited, answers, logs };
  }
);
