// Run one feed on this computer and print its JSON.
//   npm run once                       reads the live sources
//   npm run once -- samples/<folder>   reads saved copies instead
// Set ANTHROPIC_API_KEY or X_BEARER_TOKEN to switch those parts on (live runs only).
import { tahoeRoads } from "../src/feeds/tahoe-roads/index.js";
import { replay, sampleTime } from "./replay.js";

const folder = process.argv[2];
let now = new Date();
if (folder) {
  globalThis.fetch = replay(folder);
  now = sampleTime(folder);
}
const env = folder ? {} : { CLAUDE_MODEL: "claude-opus-5-6", ...process.env };
const { output } = await tahoeRoads.run({ env, previous: null, now });
console.log(JSON.stringify(tahoeRoads.view(output, now), null, 2));
