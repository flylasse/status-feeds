import Anthropic from "@anthropic-ai/sdk";

// One request, one JSON answer. Throws when there is no usable answer, and the
// feed then falls back to its own plain summary.
export async function askClaude({ apiKey, model, system, input, schema, baseURL }) {
  const client = new Anthropic({ apiKey, baseURL, timeout: 60_000, maxRetries: 1 });
  const response = await client.messages.create({
    model,
    max_tokens: 4000,
    system,
    messages: [{ role: "user", content: input }],
    output_config: { effort: "low", format: { type: "json_schema", schema } },
  });
  if (response.stop_reason !== "end_turn") throw new Error(`Claude stopped: ${response.stop_reason}`);
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return { answer: JSON.parse(text), usage: response.usage };
}
