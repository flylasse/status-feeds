// Persistent store for feed outputs and rolling state (Firestore on Cloud Run, in-memory locally).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIREBASE_CONFIG_PATH = path.resolve(HERE, "../firebase-applet-config.json");

function readFirebaseConfig() {
  if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}

function sanitizeForFirestore(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createStore(env = {}) {
  const fileCfg = readFirebaseConfig();
  const projectId = env.GCP_PROJECT_ID || env.GOOGLE_CLOUD_PROJECT || fileCfg.projectId || null;
  const databaseId = env.FIRESTORE_DATABASE_ID || fileCfg.firestoreDatabaseId || null;
  const useFirestore = Boolean(databaseId) && (Boolean(env.K_SERVICE) || env.USE_FIRESTORE === "true");

  if (!useFirestore) {
    const records = new Map();
    return {
      mode: "memory",
      async load(feedId) {
        return records.get(feedId) ?? null;
      },
      async save(feedId, record) {
        records.set(feedId, record);
      },
    };
  }

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(projectId ? { projectId } : undefined);
  const db = getFirestore(app, databaseId);

  return {
    mode: "firestore",
    async load(feedId) {
      const [outputSnap, stateSnap] = await Promise.all([
        db.collection("feeds").doc(feedId).get(),
        db.collection("feed_state").doc(feedId).get(),
      ]);
      if (!outputSnap.exists) return null;
      const outputDoc = outputSnap.data();
      const stateDoc = stateSnap.exists ? stateSnap.data() : null;
      return {
        output: outputDoc?.output ?? null,
        state: stateDoc?.state ?? {},
      };
    },
    async save(feedId, record) {
      const updatedAt = new Date().toISOString();
      const cleanOutput = sanitizeForFirestore(record.output);
      const cleanState = sanitizeForFirestore(record.state ?? {});
      await Promise.all([
        db.collection("feeds").doc(feedId).set({
          feedId,
          output: cleanOutput,
          updatedAt,
        }),
        db.collection("feed_state").doc(feedId).set({
          feedId,
          state: cleanState,
          updatedAt,
        }),
      ]);
    },
  };
}
