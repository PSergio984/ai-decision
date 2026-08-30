"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Edge,
  type OnConnect,
  Panel,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { nanoid } from "nanoid";
import { PromptNode } from "./PromptNode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import type { Workflow, PromptNode as WorkflowNode, YesNo, ExecutionState } from "@/lib/graph/types";
import { demoWorkflowFixture } from "@/lib/graph/types";
import { getEntryNodeId, isValidConnection as isValidConnectionHelper, validateWorkflow, hasCycle } from "@/lib/graph/helpers";
import {
  saveCurrentDraft,
  saveWorkflow,
  listWorkflows,
  loadCurrentWorkflow,
  exportWorkflowJson,
  importWorkflowJson,
  workflowKey,
} from "@/lib/graph/persistence";

const nodeTypes = { prompt: PromptNode };

type RunResult = {
  visited: string[];
  answers: Record<string, YesNo>;
  logs: Array<{ nodeId: string; prompt: string; answer: YesNo; startedAt: string; durationMs: number }>;
};

function useDebouncedEffect(fn: () => void, deps: unknown[], delay = 300) {
  const ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (ref.current) clearTimeout(ref.current);
    ref.current = setTimeout(fn, delay);
    return () => {
      if (ref.current) clearTimeout(ref.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps]);
}

function InnerFlowCanvas() {
  const { toast } = useToast();
  const [nodes, setNodes, onNodesChange] = useNodesState([] as WorkflowNode[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([] as Edge[]);
  const [workflowName, setWorkflowName] = useState("Untitled Workflow");
  const [workflowId, setWorkflowId] = useState<string>(() => nanoid(8));
  const [inputText, setInputText] = useState("Hello, I need help with my order");
  const [isRunning, setIsRunning] = useState(false);
  const [executionState, setExecutionState] = useState<ExecutionState>({});
  const [visitedOrder, setVisitedOrder] = useState<string[]>([]);
  const [logs, setLogs] = useState<RunResult["logs"]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // hydrate from localStorage / demo
  useEffect(() => {
    const current = loadCurrentWorkflow();
    if (current && current.nodes.length > 0) {
      setWorkflowId(current.id);
      setWorkflowName(current.name);
      setNodes(current.nodes as unknown as WorkflowNode[]);
      setEdges(current.edges as unknown as Edge[]);
    } else {
      // seed demo fixture once
      setWorkflowId(demoWorkflowFixture.id);
      setWorkflowName(demoWorkflowFixture.name);
      setNodes(demoWorkflowFixture.nodes as unknown as WorkflowNode[]);
      setEdges(demoWorkflowFixture.edges as unknown as Edge[]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // prompt editing via custom event from PromptNode
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { id: string; prompt: string };
      setNodes((nds) => nds.map((n) => (n.id === detail.id ? { ...n, data: { ...n.data, prompt: detail.prompt } } : n)) as WorkflowNode[]);
    };
    window.addEventListener("prompt-node:change", handler as EventListener);
    return () => window.removeEventListener("prompt-node:change", handler as EventListener);
  }, [setNodes]);

  // auto-save draft debounced
  useDebouncedEffect(
    () => {
      if (nodes.length === 0 && edges.length === 0) return;
      const workflow: Workflow = {
        id: workflowId,
        name: workflowName,
        nodes: nodes as unknown as Workflow["nodes"],
        edges: edges as unknown as Workflow["edges"],
        schemaVersion: 1,
      };
      saveCurrentDraft(workflow);
    },
    [nodes, edges, workflowId, workflowName],
    300
  );

  const workflow: Workflow = useMemo(
    () => ({
      id: workflowId,
      name: workflowName,
      nodes: nodes as unknown as Workflow["nodes"],
      edges: edges as unknown as Workflow["edges"],
      schemaVersion: 1,
    }),
    [workflowId, workflowName, nodes, edges]
  );

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      const fakeWorkflow: Workflow = {
        id: workflowId,
        name: workflowName,
        nodes: nodes as unknown as Workflow["nodes"],
        edges: edges as unknown as Workflow["edges"],
        schemaVersion: 1,
      };
      const ok = isValidConnectionHelper(fakeWorkflow, {
        source: connection.source ?? "",
        sourceHandle: connection.sourceHandle ?? "",
        target: connection.target ?? "",
      });
      if (!ok) {
        toast({ title: "Invalid connection", description: "Each source can have at most one YES and one NO edge, no self-loops.", variant: "destructive" });
        return;
      }
      const edge: Edge = {
        ...connection,
        id: `e-${nanoid(6)}`,
        label: connection.sourceHandle === "yes" ? "YES" : "NO",
        data: { edgeType: connection.sourceHandle === "yes" ? "YES" : "NO" },
        style: { stroke: connection.sourceHandle === "yes" ? "#16a34a" : "#dc2626", strokeWidth: 2 },
      } as Edge;
      setEdges((eds) => addEdge(edge, eds));
    },
    [nodes, edges, workflowId, workflowName, setEdges, toast]
  );

  const addNode = useCallback(() => {
    const id = `n${nanoid(4)}`;
    const position = { x: 100 + Math.random() * 80, y: 100 + Math.random() * 60 };
    const newNode: WorkflowNode = {
      id,
      type: "prompt",
      position,
      data: { prompt: "", label: `Node ${nodes.length + 1}` },
    } as unknown as WorkflowNode;
    setNodes((nds) => [...nds, newNode] as WorkflowNode[]);
    toast({ title: "Node added", description: id });
  }, [nodes.length, setNodes, toast]);

  const handleSaveAs = useCallback(() => {
    const name = window.prompt("Workflow name:", workflowName);
    if (!name) return;
    const newId = nanoid(8);
    const toSave: Workflow = { ...workflow, id: newId, name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    if (hasCycle(toSave)) {
      toast({ title: "Cannot save", description: "Workflow contains a cycle — remove the cycle first.", variant: "destructive" });
      return;
    }
    saveWorkflow(toSave);
    setWorkflowId(newId);
    setWorkflowName(name);
    toast({ title: "Saved", description: `Saved as ${name} (${newId})` });
  }, [workflow, workflowName, toast]);

  const handleExport = useCallback(() => {
    const json = exportWorkflowJson(workflow);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `workflow-${workflowName.replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [workflow, workflowName]);

  const handleImportClick = useCallback(() => fileInputRef.current?.click(), []);
  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result ?? "");
        const res = importWorkflowJson(text);
        if (!res.ok) {
          toast({ title: "Invalid workflow file", description: res.error, variant: "destructive" });
          return;
        }
        setWorkflowId(res.workflow.id);
        setWorkflowName(res.workflow.name);
        setNodes(res.workflow.nodes as unknown as WorkflowNode[]);
        setEdges(res.workflow.edges as unknown as Workflow["edges"] as unknown as Edge[]);
                toast({ title: "Imported", description: res.workflow.name });
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [setNodes, setEdges, toast]
  );

  const handleClear = useCallback(() => {
    if (!window.confirm("Clear canvas? This removes all nodes/edges from the current draft.")) return;
    setNodes([] as WorkflowNode[]);
    setEdges([] as Edge[]);
    setVisitedOrder([]);
    setLogs([]);
    setExecutionState({});
    localStorage.removeItem(workflowKey(workflowId));
    toast({ title: "Cleared" });
  }, [setNodes, setEdges, workflowId, toast]);

  const handleRun = useCallback(async () => {
    const entry = getEntryNodeId(workflow);
    if (!entry) {
      toast({ title: "Cannot run", description: "Workflow must have exactly one entry node (no incoming edges).", variant: "destructive" });
      return;
    }
    if (hasCycle(workflow)) {
      toast({ title: "Cannot run", description: "Workflow contains a cycle — remove it first.", variant: "destructive" });
      return;
    }
    const emptyPromptNode = workflow.nodes.find((n) => !n.data.prompt.trim());
    if (emptyPromptNode) {
      toast({ title: "Cannot run", description: `Node ${emptyPromptNode.id} has empty prompt.`, variant: "destructive" });
      return;
    }
    setIsRunning(true);
    setShowLogs(true);
    // optimistic: mark entry running
    setExecutionState({ [entry]: "running" });
    setVisitedOrder([]);
    setLogs([]);
    try {
      const res = await fetch("/api/workflow/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph: workflow, input: inputText }),
      });
      const data = (await res.json()) as { ok?: boolean; runId?: string; visited?: string[]; answers?: Record<string, YesNo>; logs?: RunResult["logs"]; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `Run failed ${res.status}`);
      }
      // In dev without Inngest dev server, the API may return visited directly (fallback).
      // Otherwise it returns runId and we poll GET /api/workflow/runs/:runId
      let visited: string[] = data.visited ?? [];
      let answers: Record<string, YesNo> = data.answers ?? {};
      let runLogs: RunResult["logs"] = data.logs ?? [];
      if (data.runId && !data.visited) {
        // poll up to 8s for completion (Inngest loop is ~1-3s for 3 nodes)
        for (let i = 0; i < 16; i++) {
          await new Promise((r) => setTimeout(r, 500));
          const poll = await fetch(`/api/workflow/runs/${data.runId}`);
          const pj = (await poll.json()) as { status?: string; visited?: string[]; answers?: Record<string, YesNo>; logs?: RunResult["logs"]; error?: string };
          if (pj.visited && pj.visited.length > 0) {
            visited = pj.visited;
            answers = pj.answers ?? {};
            runLogs = pj.logs ?? [];
            break;
          }
          if (pj.status === "failed") throw new Error(pj.error ?? "Run failed");
        }
      }
      if (visited.length === 0) throw new Error("Run returned empty visited order");
      // polish: visual execution state + animated edges
      const state: ExecutionState = {};
      visited.forEach((id) => (state[id] = "success"));
      setExecutionState(state);
      setVisitedOrder(visited);
      setLogs(runLogs.length ? runLogs : visited.map((id) => ({ nodeId: id, prompt: workflow.nodes.find((n) => n.id === id)?.data.prompt ?? "", answer: answers[id] ?? "YES", startedAt: new Date().toISOString(), durationMs: 0 } as RunResult["logs"][number])));
      // animate visited edges
      setEdges((eds) =>
        eds.map((e) => {
          const isTraversed = visited.includes(e.source) && visited.includes(e.target) && (e.sourceHandle === "yes" ? answers[e.source] === "YES" : answers[e.source] === "NO");
          return {
            ...e,
            animated: !!isTraversed,
            style: { ...(e.style as object), strokeWidth: isTraversed ? 3 : 2, stroke: e.sourceHandle === "yes" ? "#16a34a" : "#dc2626" },
          } as Edge;
        })
      );
      toast({ title: "Run complete", description: `Visited: ${visited.join(" → ")}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast({ title: "Run failed", description: msg, variant: "destructive" });
      setExecutionState((s) => ({ ...s, [getEntryNodeId(workflow) ?? "unknown"]: "error" }));
    } finally {
      setIsRunning(false);
    }
  }, [workflow, inputText, toast, setEdges]);

  // inject execution status into nodes for PromptNode ring (derived, not persisted)
  const displayNodes = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        data: { ...n.data, _executionStatus: executionState[n.id] ?? "idle" },
      })) as WorkflowNode[],
    [nodes, executionState]
  );

  const displayEdges = useMemo(() => edges, [edges]);

  return (
    <div className="flex h-[calc(100vh-0px)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={addNode}>
            + Add Node
          </Button>
          <Button size="sm" variant="outline" onClick={handleSaveAs}>
            Save as…
          </Button>
          <Button size="sm" variant="outline" onClick={handleExport}>
            Export
          </Button>
          <Button size="sm" variant="outline" onClick={handleImportClick}>
            Import
          </Button>
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileChange} />
          <Button size="sm" variant="ghost" onClick={handleClear}>
            Clear
          </Button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            <Input value={workflowName} onChange={(e) => setWorkflowName(e.target.value)} className="h-8 w-[180px]" placeholder="Workflow name" aria-label="Workflow name" />
            <span className="text-xs text-muted-foreground">{nodes.length} nodes · {edges.length} edges</span>
            {visitedOrder.length > 0 && <Badge variant="secondary">Order: {visitedOrder.join(" → ")}</Badge>}
          </div>
          <Button size="sm" variant="secondary" onClick={() => setShowLogs((v) => !v)}>
            {showLogs ? "Hide logs" : "Show logs"}
          </Button>
          <Button size="sm" onClick={handleRun} disabled={isRunning} aria-busy={isRunning}>
            {isRunning ? "Running…" : "Run workflow"}
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 relative">
          <ReactFlow
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            nodes={displayNodes as any}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            fitView
            className="bg-zinc-50"
          >
            <Background />
            <Controls />
            <MiniMap />
            <Panel position="top-left" className="bg-white/90 backdrop-blur rounded-md border px-2 py-1 text-xs text-muted-foreground">
              Drag to move · Click textarea to edit prompt · Connect <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-600" /> YES</span> /{" "}
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-600" /> NO</span>
            </Panel>
          </ReactFlow>
        </div>

        {/* Right panel: input + logs + saved list */}
        <div className="w-[360px] shrink-0 border-l bg-card flex flex-col overflow-hidden">
          <div className="p-3 border-b space-y-3">
            <div>
              <label className="text-xs font-medium">Workflow input (sent to each Node prompt)</label>
              <Textarea value={inputText} onChange={(e) => setInputText(e.target.value)} className="mt-1 min-h-[64px] text-sm" placeholder="User message to evaluate…" />
              <p className="text-[11px] text-muted-foreground mt-1">Per <code>buildUserPrompt</code> — combines with each <code>Node.data.prompt</code> then calls OpenAI with tool <code>strict:true</code>.</p>
            </div>
            <div className="flex gap-2 text-xs text-muted-foreground">
              <span>Entry: {getEntryNodeId(workflow) ?? "— (need single entry)"}</span>
              {hasCycle(workflow) && <span className="text-destructive font-medium">Cycle detected!</span>}
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            {showLogs ? (
              <div className="p-3 space-y-3">
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">Execution logs</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {logs.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No runs yet — click Run workflow.</p>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-xs text-muted-foreground">Order: {visitedOrder.join(" → ")}</div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b text-muted-foreground">
                                <th className="text-left py-1 px-1">#</th>
                                <th className="text-left py-1 px-1">Node</th>
                                <th className="text-left py-1 px-1">Prompt</th>
                                <th className="text-left py-1 px-1">Answer</th>
                                <th className="text-left py-1 px-1">ms</th>
                              </tr>
                            </thead>
                            <tbody>
                              {logs.map((l, i) => (
                                <tr key={l.nodeId} className="border-b last:border-0">
                                  <td className="py-1 px-1">{i + 1}</td>
                                  <td className="py-1 px-1 font-mono text-[11px]">{l.nodeId}</td>
                                  <td className="py-1 px-1 max-w-[140px] truncate" title={l.prompt}>
                                    {l.prompt.slice(0, 48)}
                                  </td>
                                  <td className="py-1 px-1">
                                    <Badge variant={l.answer === "YES" ? "default" : "secondary"} className={l.answer === "YES" ? "bg-emerald-600" : ""}>
                                      {l.answer}
                                    </Badge>
                                  </td>
                                  <td className="py-1 px-1">{l.durationMs}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm">Saved workflows</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-2">
                    <SavedList
                      onLoad={(wf) => {
                        setWorkflowId(wf.id);
                        setWorkflowName(wf.name);
                        setNodes(wf.nodes as unknown as WorkflowNode[]);
                        setEdges(wf.edges as unknown as Workflow["edges"] as unknown as Edge[]);
                        toast({ title: "Loaded", description: wf.name });
                      }}
                    />
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="p-3">
                <p className="text-sm text-muted-foreground">Logs hidden — click Show logs to see execution order, per-node answers, and saved workflows.</p>
                <div className="mt-3">
                  <SavedList
                    onLoad={(wf) => {
                      setWorkflowId(wf.id);
                      setWorkflowName(wf.name);
                      setNodes(wf.nodes as unknown as WorkflowNode[]);
                      setEdges(wf.edges as unknown as Workflow["edges"] as unknown as Edge[]);
                      toast({ title: "Loaded", description: wf.name });
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SavedList({ onLoad }: { onLoad: (w: Workflow) => void }) {
  const [list, setList] = useState<Workflow[]>([]);
  const refresh = useCallback(() => setList(listWorkflows()), []);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, [refresh]);
  if (list.length === 0) return <p className="text-xs text-muted-foreground">No saved workflows yet — use Save as…</p>;
  return (
    <ul className="space-y-1">
      {list.map((w) => (
        <li key={w.id} className="flex items-center justify-between rounded-md border px-2 py-1.5 text-xs">
          <span className="truncate">
            <span className="font-medium">{w.name}</span> <span className="text-muted-foreground">· {w.nodes.length} nodes · {w.id.slice(0, 6)}</span>
          </span>
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onLoad(w)}>
            Load
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function FlowCanvas() {
  return <InnerFlowCanvas />;
}

// We need a wrapper that provides ReactFlow context for useReactFlow() inside InnerFlowCanvas. 
// InnerFlowCanvas itself calls useReactFlow(), so it must be inside ReactFlowProvider. To avoid restructuring, we render ReactFlow directly inside InnerFlowCanvas and use the hooks that are valid inside that context — but InnerFlowCanvas currently calls useReactFlow outside. Fix: make InnerFlowCanvas not call useReactFlow at top level? Actually useReactFlow is valid because ReactFlow component provides context to its children, but InnerFlowCanvas IS the parent of ReactFlow — so useReactFlow would be outside. Workaround: split — have Outer that renders ReactFlow and passes handlers, or use a nested component for the hooks.
// For v1 we cheat: guard getViewport — if useReactFlow throws, fallback to no viewport.
// To keep simple and avoid provider dance, we inline a small Provider wrapper:

// Re-export a provider-wrapped version for page.tsx
export function FlowCanvasWithProvider() {
  // This is the version page.tsx should use when it wraps with ReactFlowProvider externally. For now InnerFlowCanvas handles its own ReactFlow instance so we just re-export.
  return <FlowCanvas />;
}
