// Writes featured.json into the published site: the apps the store's Discover page shows first, in its order (the
// feature, then the stories), for a page outside the store to show the same ones. Foundry's Home shows them as its
// Featured row. A View has no network, so nothing else can read the store's choice from the holo.
//
// The choice is discover.js, the same file the store's page runs, asking the same model: the holo this run just
// built, served once by `prism-code run <holo>` (which checks it first) and asked over its /_hologram/intent, as the
// store's own page asks it. An answer outside the protocol stops the run, so a site is never published with a list
// the model did not give. Each pick's cover is written beside the list (covers/<key>.jpg, the key tools/covers.mjs
// names it by), so the list itself stays small.
//
// Usage: node tools/featured.mjs <site-dir> <app.holo>
//   PRISM_CODE names the prism-code package to run (default prism-code@0.11.3, the workflow's pin).
import { spawn, spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { coverKey } from "./covers.mjs";

const [site, holo] = process.argv.slice(2);
if (!site || !holo) throw new Error("usage: node tools/featured.mjs <site-dir> <app.holo>");
const PRISM_CODE = process.env.PRISM_CODE || "prism-code@0.11.3";
const STORE = "https://uor-foundation.github.io/prism-app-store/";

await import(new URL("../app/view/catalog.js", import.meta.url));
await import(new URL("../app/view/discover.js", import.meta.url));
const { catalog, discover } = globalThis;

// The served holo: its address is the first line it prints ("<name> (<kind>) at <url>"); until then nothing is asked.
// Windows starts npx through its shell; every argument here is a path or a fixed word.
const served = spawn("npx", ["-y", PRISM_CODE, "run", holo, "--port", "0"], { stdio: ["ignore", "pipe", "inherit"], shell: process.platform === "win32" });
const origin = await new Promise((done, failed) => {
  let said = "";
  served.stdout.on("data", (chunk) => {
    said += chunk;
    const at = / at (http:\/\/[^\s]+)/.exec(said);
    if (at) done(new URL(at[1]).origin);
  });
  served.once("exit", (code) => failed(new Error(`prism-code refused to serve ${holo} (exit ${code})`)));
});

// One request, one answer. The same request is never asked twice.
const asked = new Map();
async function invoke(request) {
  if (asked.has(request)) return asked.get(request);
  const response = await fetch(`${origin}/_hologram/intent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: 1, name: "application.invoke", payload: request }) });
  const reply = await response.json();
  if (!response.ok || !Array.isArray(reply.outputs)) throw new Error(`the store's model refused "${request}": ${reply.error ?? response.status}`);
  asked.set(request, reply.outputs[0]);
  return reply.outputs[0];
}

let feature, stories;
try {
  ({ feature, stories } = await discover.choose(invoke, catalog));
} finally {
  // On Windows the child is the shell, so the server under it is stopped with its tree.
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(served.pid), "/T", "/F"], { stdio: "ignore" });
  else served.kill();
}
await mkdir(join(site, "covers"), { recursive: true });
const apps = [];
for (const app of [...feature, ...stories]) {
  let cover = null;
  const jpeg = /^data:image\/jpeg;base64,(.+)$/.exec(app.cover ?? "")?.[1];
  if (jpeg) {
    cover = `covers/${coverKey(app)}.jpg`;
    await writeFile(join(site, cover), Buffer.from(jpeg, "base64"));
  }
  apps.push({
    name: app.name,
    owner: app.owner,
    line: discover.line(app),
    category: app.category,
    live: app.live,
    holo: app.holo ? { sha256: app.holo.sha256, url: app.holo.url } : null,
    external: Boolean(app.external),
    cover,
    icon: app.icon,
  });
}
const featured = { spec: "prism-app-store/featured/1", store: STORE, index: catalog.index, feature: feature.length, apps };
await writeFile(join(site, "featured.json"), JSON.stringify(featured) + "\n");
console.log(`featured: ${apps.map((a) => a.name).join(", ")} (${apps.filter((a) => a.cover).length} covers, ${asked.size} model answers)`);
