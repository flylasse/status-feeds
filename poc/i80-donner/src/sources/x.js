// Optional X API v2 reader using ONE combined boolean query for all relevant I-80 accounts.
// Respects check_interval_minutes and daily post cap to keep spend inside the monthly limit.
import { X_ACCOUNTS } from "../config.js";
import { getText } from "../http.js";
import { minutesBetween, pacificDay } from "../time.js";

const MIN_MAX_RESULTS = 10; // Smallest page size X search/recent allows

export async function readX({
  token,
  state,
  now,
  maxPostsPerDay = 25,
  checkIntervalMinutes = 30,
  historyWindowHours = 48,
  timeoutMs = 15000,
}) {
  const day = pacificDay(now);
  const keepMs = historyWindowHours * 3600000;
  const next = {
    day,
    posts_today: state?.day === day ? state.posts_today : 0,
    since_id: state?.since_id ?? null,
    checked_at: state?.checked_at ?? null,
    posts: (state?.posts ?? []).filter((p) => now.getTime() - new Date(p.time).getTime() < keepMs),
  };

  if (!token) return { state: next, status: "off", note: "off, no key" };

  const waited = next.checked_at ? minutesBetween(next.checked_at, now) : Infinity;
  if (waited !== null && waited < checkIntervalMinutes) {
    return {
      state: next,
      status: "cached",
      note: `cached (next check in ${Math.max(1, checkIntervalMinutes - waited)}m)`,
    };
  }

  if (next.posts_today + MIN_MAX_RESULTS > maxPostsPerDay) {
    return { state: next, status: "capped", note: `daily post limit reached (${next.posts_today}/${maxPostsPerDay})` };
  }

  const fromClause = X_ACCOUNTS.map((a) => `from:${a}`).join(" OR ");
  const query = new URLSearchParams({
    query: `(${fromClause}) -is:retweet -is:reply`,
    max_results: String(MIN_MAX_RESULTS),
    "post.fields": "created_at,author_id",
    expansions: "author_id",
    "user.fields": "username",
  });
  if (next.since_id) query.set("since_id", next.since_id);
  else query.set("start_time", new Date(now.getTime() - keepMs).toISOString());

  next.checked_at = now.toISOString();
  const body = JSON.parse(
    await getText(`https://api.x.com/2/tweets/search/recent?${query}`, {
      headers: { authorization: `Bearer ${token}` },
      timeoutMs,
    }),
  );

  const users = new Map((body.includes?.users ?? []).map((u) => [u.id, u.username]));
  const rawPosts = body.data ?? [];
  next.posts_today += rawPosts.length;
  if (body.meta?.newest_id) next.since_id = body.meta.newest_id;

  const seen = new Set(next.posts.map((p) => p.id));
  for (const p of rawPosts) {
    if (seen.has(p.id)) continue;
    next.posts.push({
      id: p.id,
      account: users.get(p.author_id) ?? "unknown",
      time: p.created_at,
      text: String(p.text ?? "").replace(/\s+/g, " ").trim(),
    });
  }
  next.posts.sort((a, b) => b.time.localeCompare(a.time));

  return { state: next, status: "ok", note: `${rawPosts.length} new, ${next.posts_today}/${maxPostsPerDay} today` };
}
