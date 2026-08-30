"use client";

import dynamic from "next/dynamic";
import { ToastProvider } from "@/components/ui/toast";

const FlowCanvas = dynamic(() => import("@/components/canvas/FlowCanvas").then((m) => m.FlowCanvas), {
  ssr: false,
  loading: () => <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">Loading canvas…</div>,
});

export default function Page() {
  return (
    <ToastProvider>
      <main className="h-screen flex flex-col">
        <header className="border-b bg-card px-4 py-2 flex items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold tracking-tight">Visual AI Workflow</h1>
            <p className="text-xs text-muted-foreground">Canvas · each Node is a prompt → YES/NO via Inngest + OpenAI · Track execution order · Save/load · JSON export/import · Animated edges</p>
          </div>
          <div className="text-xs text-muted-foreground hidden md:block">Inngest dev: <code className="bg-muted px-1 py-0.5 rounded">npx inngest-cli dev -u http://localhost:3000/api/inngest</code></div>
        </header>
        <div className="flex-1 min-h-0">
          <FlowCanvas />
        </div>
      </main>
    </ToastProvider>
  );
}
