# Visual AI Workflow

Visual workflow authoring and conditional LLM execution — a canvas where each prompt-driven decision branches on a strict YES/NO and Inngest orchestrates the traversal.

- **Canvas:** React Flow (`@xyflow/react` v12) — add nodes, connect YES/NO typed edges, edit prompts inline, MiniMap/Controls/Background.
- **Graph:** `Workflow { id, name, nodes, edges, viewport, schemaVersion: 1 }` with `PromptNode { prompt, label }` and `YesNoEdge { sourceHandle: yes|no → edgeType YES|NO }`, validation single entry + max 1 YES + 1 NO per node, cycle-forbid.
- **Execution:** `inngest.createFunction` with `while` + `step.run(evaluate-${nodeId})` per Node, branching on `YES|NO` via `getNextNodeId`/`getEntryNodeId`, returns `{ visited, answers, logs }` + execution order.
- **LLM:** OpenAI SDK `chat.completions.create` with Structured Outputs tool `strict:true` enum `["YES","NO"]` + `tool_choice` forced, `temperature:0`, `max_tokens:10`, `timeout:15s`, `parseYesNo` defense-in-depth + retry-once → `NonRetriableError` (no random), server-only `src/lib/openai.ts`.
- **Persistence:** `localStorage wf:<id>` + `wf:current` debounced 300ms (`toObject()`), Save-as snapshots, list `wf:*`, export `workflow-<name>-<date>.json` (incl. `viewport` + `schemaVersion`) + `validateWorkflow` + import via `Blob`.
- **Polish (4):** Visual execution state (node ring pulse green/red + `ExecutionState`), Execution logs panel (per-node `prompt/answer/ms` + order chips), JSON export/import, Animated active edges (`animated:true` on visited path).

## Stack

- Next.js 15 App Router (TypeScript `strict:true`, `src/app`), React 19, Tailwind 3.4 + Shadcn/ui (button/card/input/textarea/badge/toast), `@xyflow/react` 12.6, `inngest` 3.54, `openai` 4, `nanoid` 5, `lucide-react`, `vitest` 3 + `@testing-library`.

## Project Structure

```
src/app/layout.tsx, page.tsx (dynamic FlowCanvas)
src/app/api/inngest/route.ts → serve({ client, functions: [runWorkflow] })
src/app/api/workflow/run/route.ts → POST { graph, input } → inngest.send (or mock when USE_MOCK_LLM=1)
src/app/api/workflow/runs/[runId]/route.ts → GET poll
src/components/canvas/FlowCanvas.tsx (toolbar + canvas + right panel)
src/components/canvas/PromptNode.tsx (dual handles yes/no + textarea nodrag)
src/components/ui/* (button/card/input/textarea/badge/toast)
src/lib/graph/types.ts, helpers.ts, fixtures.ts, persistence.ts
src/lib/llm/yesNo.ts (SYSTEM_YES_NO, buildUserPrompt, parseYesNo, callOpenAIStrictYesNo)
src/lib/openai.ts (singleton)
src/inngest/client.ts, functions/runWorkflow.ts
tests/graph.test.ts, llm.test.ts, persistence.test.ts
.scratch/visual-ai-workflow/ (wayfinder map + tickets + prototype/index.html)
CONTEXT.md (Workflow/Node/Prompt/Edge/Traversal/Execution Order/Canvas/Inngest Step)
```

## Setup

```bash
npm install
cp .env.example .env.local  # set OPENAI_API_KEY=sk-proj-... (server-only)
npm run dev          # http://localhost:3000
npx --ignore-scripts=false inngest-cli@latest dev -u http://localhost:3000/api/inngest  # http://localhost:8288
```

Env: `OPENAI_API_KEY` (required for real LLM; missing → 503 unless `USE_MOCK_LLM=1` for deterministic mock per `src/app/api/workflow/run/route.ts`), `OPENAI_MODEL=gpt-4o-mini` (default), `INNGEST_EVENT_KEY`/`INNGEST_SIGNING_KEY` dummy ok local. For local demo without key: `USE_MOCK_LLM=1 npm run dev`.

## Usage

1. **Author:** `+ Add Node` → edit prompt inline (e.g., "Is this a support request?") → connect `yes` (green) → Support Node, `no` (red) → Sales Node. Each source max 1 YES + 1 NO (validated in `isValidConnection`).
2. **Save/load:** Auto-save debounced to `localStorage wf:<id>` + `wf:current`; `Save as…` creates named snapshot; list `Saved workflows` → Load. `Export` downloads JSON, `Import` validates via `validateWorkflow` + toast.
3. **Run:** set `Workflow input` (user message), click `Run workflow` → `POST /api/workflow/run` validates single entry + no cycle + no empty prompt → `inngest.send` (real LLM) or mock when `USE_MOCK_LLM=1` → `step.run(evaluate-${nodeId})` per visited Node → `visited/answers/logs` → canvas shows green/red rings + `animated` edges + `Execution Order: n1 → n2` badge + `Execution logs` table (per PDF example).
4. **Polish:** Visual state + Logs + Export/Import + Animated edges are locked per `10-polish-scope-selection.md` (deferred: retry failed node, history).

## Scripts

- `npm run dev` — Next dev (3000)
- `npm run build` — Next build
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — `vitest run` (graph/llm/persistence)
- `npm run inngest:dev` — Inngest dev server (8288)

## Testing

Seams: `parseYesNo`, `getNextNodeId`, `getEntryNodeId`, `hasCycle`, `validateWorkflow`, `isValidConnection`, `importWorkflowJson` (TDD, 30 tests). Run `npm test` — jsdom + `localStorage` mock. Typecheck `npm run typecheck`.

## Inngest Contract

- `inngest.createFunction({ id: "run-workflow", retries: 3 }, { event: "workflow/run.requested" }, async ({ event, step }) => { while(current) { await step.run(`evaluate-${nodeId}`, () => callOpenAIStrictYesNo(...)) } return { visited, answers, logs } })`
- `POST /api/workflow/run` returns `{ runId }` (real) or `{ visited, answers, logs }` (mock); `GET /api/workflow/runs/:runId` polls dev server.
- Step naming deterministic `evaluate-${nodeId}`, payload `graph` via event, `NonRetriableError` for `YesNoParseError`/cycle/entry.

## Wayfinder

Map: `.scratch/visual-ai-workflow/map.md` — 10 decision tickets (01–03 research, 04 scaffolding, 05 graph, 06 execution, 07 LLM, 08 persistence, 09 prototype `prototype/index.html`, 10 polish) all `resolved`, frontier empty. See `CONTEXT.md` for canonical language.
