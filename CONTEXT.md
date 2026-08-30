# Visual AI Workflow

Visual workflow authoring and conditional LLM execution — a canvas where each prompt-driven decision branches on a strict YES/NO and Inngest orchestrates the traversal.

## Language

**Workflow**:
A directed acyclic graph of Nodes and typed Edges authored on the Canvas.
_Avoid_: Flow, pipeline, graph (when meaning the whole workflow)

**Node**:
One AI decision step that holds a prompt and is evaluated by the LLM to YES or NO.
_Avoid_: Step, block, cell

**Prompt**:
The user-authored decision question stored in `Node.data.prompt` and sent to the LLM.
_Avoid_: Query, instruction (for the per-node content)

**Edge**:
A directed connection from a source Node to a target Node, typed YES or NO via `sourceHandle`.
_Avoid_: Link, arrow, connection (when meaning typed edge)

**Traversal**:
Following the Edge whose type matches the LLM answer from the current Node to the next.
_Avoid_: Execution, walk, routing (when meaning edge-following)

**Execution Order**:
The sequence of Node ids visited during a run, in traversal order.
_Avoid_: Path, history, trace (when meaning ordered ids)

**Canvas**:
The React Flow surface where Workflows are authored (add/connect/edit).
_Avoid_: Board, editor, stage

**Inngest Step**:
One `step.run(evaluate-${nodeId})` invocation that hosts the LLM call and is memoized per Node.
_Avoid_: Job, task (when meaning the Inngest primitive)
