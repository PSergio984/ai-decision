import OpenAI from "openai";
import { openai, OPENAI_MODEL } from "@/lib/openai";
import type { ChatCompletion } from "openai/resources/chat/completions";

export const SYSTEM_YES_NO =
  "You are a strict binary classifier. Reply with exactly one word: YES or NO. No punctuation, no explanation, no JSON, no quotes. If uncertain, choose the more likely and still reply YES or NO. Examples: YES | NO";

export function buildUserPrompt(nodePrompt: string, workflowInput: string): string {
  return `Decision prompt: ${nodePrompt}\n\nInput to evaluate:\n${workflowInput}\n\nAnswer with YES or NO only.`;
}

export type YesNo = "YES" | "NO";

export function parseYesNo(raw: unknown): YesNo | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  // Unwrap JSON-wrapped answer (tool arguments or response_format)
  try {
    const j = JSON.parse(s);
    if (j && typeof j.answer === "string") s = j.answer;
    else if (typeof j === "string") s = j;
  } catch {
    // not JSON
  }
  s = s
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/[.\s]+$/g, "")
    .trim()
    .toUpperCase();
  if (s !== "YES" && s !== "NO") {
    const m = s.match(/\b(YES|NO)\b/);
    if (m) s = m[1];
  }
  return s === "YES" || s === "NO" ? (s as YesNo) : null;
}

function extractRaw(completion: ChatCompletion): string | null {
  const msg = completion.choices[0]?.message as unknown as Record<string, unknown>;
  if (msg && typeof msg === "object") {
    const tc = (msg as Record<string, unknown>).tool_calls as Array<Record<string, unknown>> | undefined;
    if (tc?.[0]?.function) {
      const fn = tc[0].function as Record<string, unknown>;
      if (typeof fn.arguments === "string") return fn.arguments as string;
    }
    if (typeof msg.content === "string" && msg.content) return msg.content as string;
    if (typeof (msg as Record<string, unknown>).refusal === "string") return null;
  }
  return null;
}

export class YesNoParseError extends Error {
  constructor(
    public readonly raw: string | null,
    public readonly nodeId: string
  ) {
    super(`LLM returned non-YES/NO for node ${nodeId}: ${JSON.stringify(raw)?.slice(0, 200)}`);
    this.name = "YesNoParseError";
  }
}

/**
 * Strict YES/NO call — tool-calling path (preferred).
 * Retries once on parse failure, then throws. Caller (step.run) handles outer retry.
 */
export async function callOpenAIStrictYesNo(
  nodeId: string,
  nodePrompt: string,
  workflowInput: string,
  opts?: { model?: string; timeoutMs?: number }
): Promise<YesNo> {
  if (!openai) throw new Error("OPENAI_API_KEY not configured");
  const model = opts?.model ?? OPENAI_MODEL;
  const timeout = opts?.timeoutMs ?? 15_000;

  const makeRequest = () =>
    openai.chat.completions.create(
      {
        model,
        temperature: 0,
        max_tokens: 10,
        messages: [
          { role: "system", content: SYSTEM_YES_NO },
          { role: "user", content: buildUserPrompt(nodePrompt, workflowInput) },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "decide",
              description: "Return YES or NO for the decision prompt",
              parameters: {
                type: "object",
                properties: {
                  answer: { type: "string", enum: ["YES", "NO"], description: "Strict binary answer" },
                },
                required: ["answer"],
                additionalProperties: false,
              },
              strict: true,
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "decide" } },
      } as unknown as OpenAI.Chat.Completions.ChatCompletionCreateParams,
      { timeout }
    );

  for (let attempt = 0; attempt < 2; attempt++) {
    const completion = await makeRequest();
    const raw = extractRaw(completion as unknown as ChatCompletion);
    const parsed = parseYesNo(raw);
    if (parsed) return parsed;
    if (attempt === 0) continue;
    throw new YesNoParseError(raw, nodeId);
  }
  throw new YesNoParseError(null, nodeId);
}
