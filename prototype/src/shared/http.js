// NWS asks callers to name themselves. Keep personal details out of this.
const USER_AGENT = "status-feeds/0.1 (road status reader)";

export async function getText(url, { headers = {}, timeoutMs = 15000 } = {}) {
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT, ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
