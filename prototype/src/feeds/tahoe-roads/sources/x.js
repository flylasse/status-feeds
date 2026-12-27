// Optional. X charges per post it returns, so ask only for posts newer than the
// last one seen, and stop at a daily limit.
import { X_ACCOUNTS, X_KEEP_HOURS } from "../config.js";
import { getText } from "../../../shared/http.js";
import { pacificDay } from "../../../shared/time.js";

const MAX_RESULTS = 10; // the smallest page X allows

export async function readX({ token, state, now, maxPostsPerDay }) {
  const day = pacificDay(now);
  const next = {
    day,
    posts_today: state?.day === day ? state.posts_today : 0,
    since: { ...state?.since },
    posts: (state?.posts ?? []).filter((p) => now - new Date(p.time) < X_KEEP_HOURS * 3600_000),
  };
  const errors = [];
  for (const account of X_ACCOUNTS) {
    if (next.posts_today + MAX_RESULTS > maxPostsPerDay) {
      errors.push("daily post limit reached");
      break;
    }
    const query = new URLSearchParams({
      query: `from:${account} -is:retweet -is:reply`, max_results: String(MAX_RESULTS), "post.fields": "created_at",
    });
    if (next.since[account]) query.set("since_id", next.since[account]);
    else query.set("start_time", new Date(now - X_KEEP_HOURS * 3600_000).toISOString());
    try {
      const body = JSON.parse(await getText(`https://api.x.com/2/tweets/search/recent?${query}`, {
        headers: { authorization: `Bearer ${token}` },
      }));
      const posts = body.data ?? [];
      next.posts_today += posts.length;
      if (body.meta?.newest_id) next.since[account] = body.meta.newest_id;
      next.posts.push(...posts.map((p) => ({ id: p.id, account, time: p.created_at, text: p.text })));
    } catch (error) {
      errors.push(`${account}: ${error.message}`);
    }
  }
  next.posts.sort((a, b) => b.time.localeCompare(a.time));
  return { state: next, errors };
}
