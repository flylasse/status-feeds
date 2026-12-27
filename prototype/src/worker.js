// The timer runs every feed; the web address hands back what the last run saved.
import { tahoeRoads } from "./feeds/tahoe-roads/index.js";

export const feeds = [tahoeRoads];

export default {
  async scheduled(event, env) {
    for (const feed of feeds) {
      const previous = await env.STORE.get(feed.name, "json");
      const record = await feed.run({ env, previous, now: new Date(event.scheduledTime ?? Date.now()) });
      await env.STORE.put(feed.name, JSON.stringify(record));
    }
  },

  async fetch(request, env) {
    if (request.method !== "GET") return json({ error: "Only GET is supported" }, 405);
    const path = new URL(request.url).pathname.replace(/^\/|\/$/g, "");
    const feed = feeds.find((f) => f.name === path);
    if (!feed) return json({ error: "Unknown feed", feeds: feeds.map((f) => `/${f.name}`) }, 404);
    const record = await env.STORE.get(feed.name, "json");
    if (!record) return json({ error: "No data yet, the first run has not finished" }, 503);
    return json(feed.view(record.output, new Date()));
  },
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": status === 200 ? "public, max-age=60" : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}
