"use client";

import { Handle, Position, type NodeProps, useReactFlow } from "@xyflow/react";
import type { PromptNode } from "@/lib/graph/types";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useCallback } from "react";

type PromptNodeProps = NodeProps<PromptNode> & {
  // executionState is injected via node.data? We keep it separate: use selected + data.status if present, but v1 status lives outside node (see FlowCanvas). For polish, we read data._executionStatus if set by canvas.
};

export function PromptNode({ id, data, selected }: PromptNodeProps) {
  // data may contain _executionStatus injected by FlowCanvas for visual execution state polish
  const execStatus = (data as unknown as { _executionStatus?: string })._executionStatus as
    | "idle"
    | "running"
    | "success"
    | "error"
    | undefined;

  const { setNodes } = useReactFlow();
  const onChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const prompt = e.target.value;
      // Update the node's own data directly inside the React Flow store — no window event (fixes Feature Envy)
      setNodes((nds) =>
        nds.map((n) => (n.id === id ? { ...n, data: { ...(n.data as Record<string, unknown>), prompt } } : n))
      );
    },
    [id, setNodes]
  );

  // Ring color by execution state (polish: visual execution state)
  const ringClass =
    execStatus === "running"
      ? "ring-2 ring-amber-500 animate-pulse border-amber-500"
      : execStatus === "success"
        ? "ring-2 ring-emerald-500 border-emerald-500"
        : execStatus === "error"
          ? "ring-2 ring-red-500 border-red-500"
          : selected
            ? "ring-2 ring-zinc-900"
            : "";

  return (
    <div className={cn("rounded-xl border bg-card p-3 shadow-sm min-w-[220px] max-w-[280px] relative", ringClass)}>
      {/* target handle left */}
      <Handle
        type="target"
        position={Position.Left}
        id="target"
        className="!w-3 !h-3 !bg-zinc-400 !border-2 !border-white"
        title="target"
      />
      <div className="text-[11px] font-semibold tracking-wide text-muted-foreground truncate">
        {(data.label ?? id).toString().slice(0, 24)}
      </div>
      <Textarea
        value={data.prompt}
        onChange={onChange}
        onKeyDown={(e) => e.stopPropagation()}
        placeholder="Enter decision prompt..."
        className="nodrag mt-2 min-h-[72px] resize-y text-sm bg-background"
        aria-label={`Prompt for ${id}`}
      />
      {/* source handles right */}
      <Handle
        type="source"
        position={Position.Right}
        id="yes"
        className="!w-3 !h-3 !bg-emerald-600 !border-2 !border-white"
        style={{ top: "35%" }}
        title="YES"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="no"
        className="!w-3 !h-3 !bg-red-600 !border-2 !border-white"
        style={{ top: "65%" }}
        title="NO"
      />
      <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-600" /> YES
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-red-600" /> NO
        </span>
      </div>
    </div>
  );
}
