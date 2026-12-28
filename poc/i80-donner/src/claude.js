// Zero-dependency Anthropic Messages API client using Node 22 fetch.
// Defaults to claude-haiku-5-5 with structured JSON output.

export async function askClaude({
  apiKey,
  model = "claude-haiku-5-5",
  baseURL = "https://api.anthropic.com",
  system,
  input,
  schema,
  timeoutMs = 30000,
}) {
  const endpoint = `${baseURL.replace(/\/+$/, "")}/v1/messages`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system,
      messages: [{ role: "user", content: input }],
      output_config: { effort: "low", format: { type: "json_schema", schema } },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Claude HTTP ${response.status}`);
  }
  const body = await response.json();
  if (body.stop_reason && body.stop_reason !== "end_turn") {
    throw new Error(`Claude stopped: ${body.stop_reason}`);
  }
  const text = (body.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (!text) throw new Error("Claude returned no text");
  return { answer: JSON.parse(text), usage: body.usage ?? null };
}
