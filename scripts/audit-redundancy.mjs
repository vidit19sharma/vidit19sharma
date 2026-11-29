#!/usr/bin/env node
// Redundancy pass (references/redundancy.md): which tiles show which dataset, what auto-resolves, what to ask. Prints only.
import { args, readJSON } from "./_lib.mjs";

const a = args(`
Usage: node audit-redundancy.mjs --config profile.config.json
Prints dataset → tiles, the auto-resolutions (as a config patch) and the questions to ask. Never edits the config; exits 0.`, ["config"]);
const C = readJSON(a.config), term = !!C.links?.terminal;
const S = { hero: "session", ascii: true, neofetch: true, heatmap: "square", monthly: true, projects: true, stack: true, snake: false, footer: true, terminal: term, ...C.sections };
const on = (k) => !!S[k] && S[k] !== "none";
let V = C.terminal_variant || "split";
const patch = {}, auto = [];
// (b) strict subsets resolve without asking.
if (on("snake") && on("monthly")) (patch["sections.snake"] = false), auto.push("snake ⊂ monthly (same year of contributions, less legible) → drop snake");
if (on("heatmap") && on("monthly")) (patch["sections.heatmap"] = false), auto.push("heatmap vs monthly → keep monthly (aggregates the same year; GitHub's graph already shows the daily grid)");
const heat = on("heatmap") && patch["sections.heatmap"] !== false, snake = on("snake") && patch["sections.snake"] !== false;
if (term && on("terminal") && V === "split" && on("neofetch") && on("monthly") && !heat)
  (patch.terminal_variant = V = "cta"), auto.push("terminal split replay ⊂ neofetch + monthly → terminal_variant cta (beside neofetch)");

// kind: "" toggleable via sections.<key>, "native" GitHub chrome, "fixed" no toggle, "auto-drop" resolved above (not counted).
const T = (n, shown, kind = "", key) => ({ n, shown, kind, key: kind ? undefined : key });
const D = {
  identity: [T("hero", on("hero"), "", "hero"), T("neofetch", on("neofetch"), "", "neofetch"), T("about", true, "fixed"), T("ascii", on("ascii"), "", "ascii")],
  "contributions (last year)": [T("heatmap", on("heatmap"), heat ? "" : "auto-drop", "heatmap"), T("monthly", on("monthly"), "", "monthly"), T("snake", on("snake"), snake ? "" : "auto-drop", "snake"),
    T("GitHub graph", true, "native"), T("terminal split strip", term && on("terminal") && V === "split")],
  languages: [T("neofetch bar", on("neofetch")), T("stack icons", on("stack"), "", "stack")],
  projects: [T("project cards", on("projects"), "", "projects"), T("pins", true, "native")],
  "terminal link": [T("About bullet", term, "fixed"), T("footer", term && on("footer"), "", "footer"), T(`terminal ${V} card`, term && on("terminal"), "", "terminal"), T("stack-icon link", term && on("stack"), "fixed")],
};
const WHY = {
  identity: "keep all: hero and neofetch repeat name/role, but the ASCII portrait and About bullets carry nothing else on the page",
  "terminal link": "keep all: links are one line each and the card is the only one with proof; drop the footer only if the page feels long",
};
console.log("dataset | tiles shown | count | status");
const asks = [];
for (const [d, tiles] of Object.entries(D)) {
  const all = tiles.filter((t) => t.shown), shown = all.filter((t) => t.kind !== "auto-drop"), n = shown.length;
  console.log(`${d} | ${all.map((t) => t.n + (t.kind ? ` (${t.kind})` : "")).join(", ") || "-"} | ${n} | ${n > 2 ? "ASK" : "ok"}`);
  if (n <= 2) continue;
  const opts = ["keep all", ...shown.filter((t) => t.key).map((t) => `drop ${t.n} (sections.${t.key}: ${t.key === "hero" ? "\"none\"" : "false"})`)];
  if (d === "terminal link" && V !== "cta" && on("neofetch") && !heat) opts.push("combine: CTA beside neofetch (terminal_variant: cta)");
  asks.push(`${d} appears ${n}× (${shown.map((t) => t.n).join(", ")}). Options: ${opts.join(" | ")}. Recommended: ${WHY[d] || opts[1] || opts[0]}.`);
}
console.log(`\nAuto-resolved:${auto.length ? "\n- " + auto.join("\n- ") : " none"}`);
if (auto.length) console.log(`Config patch: ${JSON.stringify(patch)}`);
console.log(`\nAsk (one question each, Question tool):${asks.length ? "\n- " + asks.join("\n- ") : " none"}`);
