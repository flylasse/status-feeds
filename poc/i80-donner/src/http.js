// HTTP fetch helpers using Node 22 built-in fetch.
// NWS asks callers to identify themselves without personal details.
const USER_AGENT = "status-feeds-poc/0.1 (I-80 Donner Pass monitor)";

export async function getText(url, { headers = {}, timeoutMs = 15000 } = {}) {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

export async function getJson(url, opts = {}) {
  const text = await getText(url, {
    ...opts,
    headers: { accept: "application/json, application/geo+json", ...opts.headers },
  });
  return JSON.parse(text);
}
