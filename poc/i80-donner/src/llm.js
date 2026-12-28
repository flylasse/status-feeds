// Direct zero-dependency multi-provider LLM client for the I-80 Donner Pass POC.
// Supports two wire formats (OpenAI-compatible and Anthropic) across Gemini, Proton Lumo,
// OpenAI, and Anthropic — selecting ONE provider per run (no fallback chain in the POC).
import { askClaude } from "./claude.js";

export const PROVIDERS = {
  gemini: {
    protocol: "openai-compatible",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-3.5-flash-lite",
    keyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    schemaMode: "json_schema",
  },
  lumo: {
    protocol: "openai-compatible",
    baseURL: "https://lumo-api.proton.me/v1",
    defaultModel: "lumo-lite",
    keyEnv: "LUMO_API_KEY",
    modelEnv: "LUMO_MODEL",
    schemaMode: "prompt",
  },
  openai: {
    protocol: "openai-compatible",
    baseURL: "https://api.openai.com/v1",
    defaultModel: "gpt-5-mini",
    keyEnv: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    schemaMode: "json_schema",
  },
  anthropic: {
    protocol: "anthropic",
    baseURL: "https://api.anthropic.com",
    defaultModel: "claude-haiku-5-5",
    keyEnv: "ANTHROPIC_API_KEY",
    modelEnv: "CLAUDE_MODEL",
    schemaMode: "json_schema",
  },
};

const AUTO_ORDER = ["lumo", "gemini", "openai", "anthropic"];

export function resolveLlm(env = {}) {
  const requested = String(env.LLM_PROVIDER ?? "").trim().toLowerCase();
  if (requested === "none") return null;

  const pick = (name) => {
    const preset = PROVIDERS[name];
    if (!preset) throw new Error(`Unknown LLM_PROVIDER "${name}"`);
    const apiKey = env[preset.keyEnv];
    if (!apiKey) return null;
    return {
      provider: name,
      protocol: preset.protocol,
      baseURL: env[`${name.toUpperCase()}_BASE_URL`] || env.LLM_BASE_URL || preset.baseURL,
      model: env.LLM_MODEL || env[preset.modelEnv] || preset.defaultModel,
      apiKey,
      schemaMode: preset.schemaMode,
    };
  };

  if (requested) return pick(requested);
  for (const name of AUTO_ORDER) {
    const resolved = pick(name);
    if (resolved) return resolved;
  }
  return null;
}

function parseJsonLoose(rawText) {
  const trimmed = String(rawText ?? "").trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    throw new Error("Model did not return valid JSON");
  }
}

export async function askLlm({
  provider,
  protocol,
  baseURL,
  model,
  apiKey,
  schemaMode = "json_schema",
  system,
  input,
  schema,
  timeoutMs = 30000,
}) {
  if (protocol === "anthropic") {
    return askClaude({ apiKey, model, baseURL, system, input, schema, timeoutMs });
  }

  const endpoint = `${String(baseURL).replace(/\/+$/, "")}/chat/completions`;
  let effectiveSystem = system;
  const payload = {
    model,
    messages: [],
  };

  if (schemaMode === "json_schema") {
    payload.response_format = {
      type: "json_schema",
      json_schema: { name: "donner_commentary", strict: true, schema },
    };
  } else {
    const keys = Object.keys(schema.properties ?? {}).join(", ");
    effectiveSystem = `${system}\n\nReturn ONLY a raw JSON object (no markdown, no explanation) with exactly these string keys: ${keys}.`;
    if (schemaMode === "json_object") {
      payload.response_format = { type: "json_object" };
    }
  }

  payload.messages = [
    { role: "system", content: effectiveSystem },
    { role: "user", content: input },
  ];

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    // Never include apiKey or raw auth headers in errors.
    throw new Error(`${provider} HTTP ${response.status}`);
  }
  const body = await response.json();
  const content = body.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((part) => (typeof part === "string" ? part : part.text ?? "")).join("")
    : String(content ?? "");
  if (!text.trim()) throw new Error(`${provider} returned empty text`);

  return {
    answer: parseJsonLoose(text),
    usage: body.usage
      ? {
          input_tokens: body.usage.prompt_tokens ?? null,
          output_tokens: body.usage.completion_tokens ?? null,
        }
      : null,
  };
}
