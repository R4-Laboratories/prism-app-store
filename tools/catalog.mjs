// Writes app/view/catalog.js from the Prism registry's index.
//
// A View has no network wherever it runs, so the store cannot read the index
// itself. This reads it here, the way <prism-frame> does: the pointer, then
// the snapshot it names, used only if its SHA-256 is the one named. Each app's
// icon and social card are carried as data: URLs so the View needs nothing from
// outside. The catalog is data only; which apps are listed, and in what order,
// is the model's answer (app/src/Contract.lex.tex), asked by app/view/app.js.
//
// Usage: node tools/catalog.mjs            write app/view/catalog.js
//        node tools/catalog.mjs --check    exit 1 when the index has changed
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const POINTER = "https://registry.uor.foundation/index/current.json";
const OUT = new URL("../app/view/catalog.js", import.meta.url);
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ICON_MAXIMUM = 64 * 1024;
const CARD_MAXIMUM = 160 * 1024;
const https = (u) => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u);
const nat = (n) => (Number.isInteger(n) && n >= 0 && n <= 999999 ? n : null);
const text = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

async function image(url, maximum) {
  if (!https(url)) return null;
  try {
    const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!response.ok || !IMAGE_TYPES.has(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length <= maximum ? `data:${type};base64,${bytes.toString("base64")}` : null;
  } catch {
    return null;
  }
}

const pointer = await (await fetch(POINTER, { cache: "no-store" })).json();
if (!/^[0-9a-f]{64}$/.test(pointer?.sha256 ?? "")) throw new Error("the index pointer names no SHA-256");
const bytes = Buffer.from(await (await fetch(new URL(`${pointer.sha256}.json`, POINTER))).arrayBuffer());
if (createHash("sha256").update(bytes).digest("hex") !== pointer.sha256) throw new Error("the index snapshot is not the SHA-256 its pointer names");
const index = JSON.parse(bytes.toString("utf8"));

if (process.argv.includes("--check")) {
  const current = await readFile(OUT, "utf8").catch(() => "");
  const held = /"index":"([0-9a-f]{64})"/.exec(current)?.[1];
  console.log(held === pointer.sha256 ? `unchanged ${held}` : `changed ${held ?? "none"} -> ${pointer.sha256}`);
  process.exit(held === pointer.sha256 ? 0 : 1);
}

const apps = [];
for (const app of index.apps ?? []) {
  if (typeof app?.name !== "string" || !https(app.live) || !/^[0-9a-f]{64}$/.test(app.fingerprint ?? "")) continue;
  const passed = nat(app.examples?.passed);
  const total = nat(app.examples?.total);
  if (passed === null || total === null) continue;
  apps.push({
    name: text(app.name, 80),
    address: text(app.address, 80),
    owner: text(app.owner, 60),
    purpose: text(app.purpose, 600),
    proposition: text(app.proposition, 400),
    live: app.live,
    repository: https(app.repository) ? app.repository : "",
    fingerprint: app.fingerprint,
    holo: /^[0-9a-f]{64}$/.test(app.holo?.sha256 ?? "") && https(app.holo?.url) ? { sha256: app.holo.sha256, url: app.holo.url, bytes: nat(app.holo.bytes) ?? 0 } : null,
    passed,
    total,
    stars: nat(app.stars) ?? 0,
    icon: await image(app.icon, ICON_MAXIMUM),
    card: await image(new URL("og.png", app.live).href, CARD_MAXIMUM),
  });
}
apps.sort((a, b) => a.fingerprint.localeCompare(b.fingerprint));

const catalog = {
  index: pointer.sha256,
  registry: POINTER,
  rejected: Number.isInteger(index.rejected) ? index.rejected : Array.isArray(index.rejected) ? index.rejected.length : 0,
  apps,
};
await writeFile(OUT, `// Written by tools/catalog.mjs from the Prism registry's index. Do not edit; run it again.\nglobalThis.catalog = Object.freeze(${JSON.stringify(catalog)});\n`);
console.log(`catalog: ${apps.length} apps from index ${pointer.sha256}, ${apps.filter((a) => a.card).length} cards, ${apps.filter((a) => a.icon).length} icons, ${catalog.rejected} rejected`);
