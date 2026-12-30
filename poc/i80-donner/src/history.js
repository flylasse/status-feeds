// Bounded State Change tracker (default History Window: 48 hours).
// Diffs consecutive Runs and supplements cold starts with official timestamp evidence
// (Caltrans sign statusTimestamp, CDEC 48h snow delta, NWS alert sent times).
import { hoursBetween, pacificShortLabel } from "./time.js";

export function buildStateChanges({
  previousSnapshot,
  previousChanges = [],
  current,
  now,
  historyWindowHours = 48,
  travelTimeChangeMinutes = 10,
}) {
  const changes = [...previousChanges];
  const nowIso = now.toISOString();

  if (previousSnapshot) {
    // EB / WB road status & chain-level transitions
    const statusSource = current.status_source ?? "caltrans_signs";
    const isFallback = statusSource.endsWith("_fallback");
    for (const dir of ["eastbound", "westbound"]) {
      const prev = previousSnapshot.directions?.[dir];
      const curr = current.directions?.[dir];
      if (!prev || !curr) continue;
      if (prev.status === "UNKNOWN" || curr.status === "UNKNOWN") continue;
      if (isFallback && prev.status === curr.status && curr.chain_level === null && prev.chain_level) {
        continue;
      }
      if (prev.status !== curr.status || prev.chain_level !== curr.chain_level) {
        const label = dir === "eastbound" ? "I-80 EB" : "I-80 WB";
        const from = prev.chain_level ? `${prev.status} (${prev.chain_level})` : prev.status;
        const to = curr.chain_level ? `${curr.status} (${curr.chain_level})` : curr.status;
        changes.push({
          occurred_at: nowIso,
          category: "Status",
          source_name: statusSource,
          summary: `${label}: ${from} -> ${to}`,
        });
      }
    }

    // NWS alert additions / removals
    const prevAlerts = new Map((previousSnapshot.alerts ?? []).map((a) => [a.id, a.event]));
    const currAlerts = new Map((current.alerts ?? []).map((a) => [a.id, a.event]));
    for (const [id, ev] of currAlerts) {
      if (!prevAlerts.has(id)) {
        changes.push({
          occurred_at: nowIso,
          category: "Warning",
          source_name: "nws_alerts",
          summary: `Issued: ${ev}`,
        });
      }
    }
    for (const [id, ev] of prevAlerts) {
      if (!currAlerts.has(id)) {
        changes.push({
          occurred_at: nowIso,
          category: "Warning",
          source_name: "nws_alerts",
          summary: `Ended/replaced: ${ev}`,
        });
      }
    }

    // New CHP I-80 incidents
    const prevInc = new Set(previousSnapshot.chp_incident_ids ?? []);
    for (const inc of current.chp_incidents ?? []) {
      if (!prevInc.has(inc.id)) {
        changes.push({
          occurred_at: inc.time || nowIso,
          category: "Fact",
          source_name: "chp_cad",
          summary: `CHP ${inc.type}: ${inc.where}`,
        });
      }
    }

    // Significant mountain CMS travel-time changes
    const prevTt = previousSnapshot.travel_times ?? {};
    for (const t of current.travel_times ?? []) {
      const key = `${t.place}|${t.destination}`;
      const prevMinutes = prevTt[key];
      if (typeof prevMinutes === "number" && Math.abs(t.minutes - prevMinutes) >= travelTimeChangeMinutes) {
        const dirLabel = t.direction === "westbound" ? "WB" : "EB";
        changes.push({
          occurred_at: nowIso,
          category: "Fact",
          source_name: "caltrans_cms",
          summary: `I-80 ${dirLabel} travel time (${t.place} to ${t.destination}): ${prevMinutes} -> ${t.minutes} min`,
        });
      }
    }
  }

  // Deduplicate & prune outside the History Window
  const seen = new Set();
  const pruned = changes
    .filter((c) => {
      const ageH = hoursBetween(c.occurred_at, now);
      if (ageH === null || ageH > historyWindowHours || ageH < -1) return false;
      const key = `${c.category}|${c.summary}|${String(c.occurred_at).slice(0, 13)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, 30);

  // Build cold-start retrospective facts strictly from official timestamps & gauges (no guessing).
  const baselineNotes = [];
  if (current.recent_sign_changes?.length) {
    const latest = current.recent_sign_changes[0];
    const dirLabel = latest.direction === "eastbound" ? "EB" : "WB";
    const statusLabel = latest.status === "R-0" ? "chains lifted (R-0)" : `${latest.status}`;
    baselineNotes.push(
      `Signs last updated to ${statusLabel} (${dirLabel}) ${pacificShortLabel(latest.at)}`,
    );
  }
  const csl = current.cdec?.stations?.CSL?.["SNOW WC"];
  if (csl && csl.delta_48h !== null && csl.delta_48h !== 0) {
    baselineNotes.push(
      `Donner Summit snow water (CSL): ${csl.delta_48h > 0 ? "+" : ""}${csl.delta_48h}" over 48h`,
    );
  }
  const blc = current.cdec?.stations?.BLC?.["SNOW DP"];
  if (blc && blc.delta_48h !== null && blc.delta_48h !== 0) {
    baselineNotes.push(
      `Blue Canyon snow depth: ${blc.delta_48h > 0 ? "+" : ""}${blc.delta_48h}" over 48h`,
    );
  }

  return {
    changes: pruned,
    baseline_notes: baselineNotes,
    snapshot: {
      directions: {
        eastbound:
          current.directions.eastbound.status === "UNKNOWN" && previousSnapshot?.directions?.eastbound
            ? previousSnapshot.directions.eastbound
            : {
                status: current.directions.eastbound.status,
                chain_level: current.directions.eastbound.chain_level,
              },
        westbound:
          current.directions.westbound.status === "UNKNOWN" && previousSnapshot?.directions?.westbound
            ? previousSnapshot.directions.westbound
            : {
                status: current.directions.westbound.status,
                chain_level: current.directions.westbound.chain_level,
              },
      },
      alerts: (current.alerts ?? []).map((a) => ({ id: a.id, event: a.event })),
      chp_incident_ids: (current.chp_incidents ?? []).map((i) => i.id),
      travel_times: Object.fromEntries(
        (current.travel_times ?? []).map((t) => [`${t.place}|${t.destination}`, t.minutes]),
      ),
    },
  };
}
