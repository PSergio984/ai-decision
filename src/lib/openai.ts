// server-only — never import from client components
import OpenAI from "openai";

if (!process.env.OPENAI_API_KEY) {
  // Allow build without key but warn; runtime will throw if actually used
  if (process.env.NODE_ENV === "production") {
    console.warn("Missing OPENAI_API_KEY — LLM calls will fail");
  }
}

export const openai =
  process.env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
        timeout: 15_000,
        maxRetries: 2,
      })
    : (null as unknown as OpenAI);

export const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
