#!/usr/bin/env node
// Project thumbnails: Playwright PNG of the live demo when possible, else a terminal-style SVG.
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { args, esc, trunc, readJSON, tryJSON, write, works, palette } from "./_lib.mjs";

const a = args(`
Usage: node render-shots.mjs --config profile.config.json [--out assets/shots/] [--audit data/audit.json] [--theme dark|light|light-warm|light-cool] [--plan]
Per project: <repo>.png (dark) + <repo>-light.png from the demo URL (needs \`npx -y playwright\` + browsers), else <repo>.svg.
Each theme: emulate prefers-color-scheme; if the page still renders the other theme, force it per project.shot_light:
"auto" (default: localStorage theme/color-theme/vite-ui-theme/chakra-ui-color-mode/mantine-color-scheme), {"localStorage":{"theme":"light"}},
{"click":"<selector>"} (theme toggle), or false (single-theme site: dark shot only). Light ≈ dark → no -light.png.
--theme other than dark writes <repo>-light.svg for SVG thumbs only (screenshots are made in the dark run). --plan: print the capture plan, no browser.
--audit (default: <config dir>/data/audit.json if present) supplies language/stars for derived SVG lines.`, ["config"]);
const C = readJSON(a.config);
const audit = tryJSON(typeof a.audit === "string" ? a.audit : join(dirname(resolve(a.config)), "data/audit.json"));
const repoInfo = (name) => audit?.repos?.find((r) => r.name.toLowerCase() === name.toLowerCase()) || {};
const out = resolve(typeof a.out === "string" ? a.out : "assets/shots/");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let pw; // lazily probed: only when some project has a demo
const safe = (s) => String(s).replace(/[^\w.-]/g, "_");
const theme = typeof a.theme === "string" ? a.theme : "dark", light = theme !== "dark", P = palette(theme);
// Dark keeps its original literals (committed thumbs stay byte-identical); light reads the palette.
const K = light ? { bg: P.card, border: P.border, muted: P.muted, text: P.text, ac: P.ac, dots: P.dots }
  : { bg: "#0d1117", border: "#30363d", muted: "#7d8590", text: "#e6edf3", ac: "#39d353", dots: ["#ff5f57", "#febc2e", "#28c840"] };

function svgThumb(p) {
  const owner = p.owner || C.user, info = repoInfo(p.repo);
  const d = (p.description || info.description || "").trim(), pushed = info.pushed_at && new Date(info.pushed_at);
  const lines = p.shot_lines?.length ? p.shot_lines.slice(0, 4) : [
    `$ gh repo view ${owner}/${p.repo}`,
    d ? `✓ ${trunc(d, 48)}` : null,
    `✓ ${info.language || p.tags?.[0] || "code"} · ★ ${info.stargazers_count ?? 0}`,
    !d && pushed ? `✓ pushed ${MON[pushed.getUTCMonth()]} ${pushed.getUTCFullYear()}` : null,
    `${trunc(p.repo, 40)} ›`,
  ].filter(Boolean);
  const last = lines.length - 1, M = "ui-monospace,SFMono-Regular,Menlo,monospace";
  const y0 = 225 - (last * 56) / 2;
  const body = lines.map((l, i) => {
    const y = Math.round(y0 + i * 56);
    if (i === last) {
      const x = +(60 + ([...l].length + 1) * 13.2).toFixed(1); // 22px mono ≈ 13.2px/char
      return `<text x="60" y="${y}" fill="${K.ac}">${esc(l)}</text><rect x="${Math.min(x, 760)}" y="${y - 20}" width="13" height="26" fill="${K.ac}"><animate attributeName="opacity" values="1;0" dur="1s" calcMode="discrete" repeatCount="indefinite"/></rect>`;
    }
    if (l.startsWith("$ ")) return `<text x="60" y="${y}"><tspan fill="${K.muted}">$</tspan> ${esc(l.slice(2))}</text>`;
    if (l.startsWith("✓")) return `<text x="60" y="${y}"><tspan fill="${K.ac}">✓</tspan>${esc(l.slice(1))}</text>`;
    return `<text x="60" y="${y}">${esc(l)}</text>`;
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"${light ? ` data-theme="${theme}"` : ""} role="img" aria-label="${esc(p.repo)}">
<style>@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
<rect width="800" height="450" fill="${K.bg}"/>
<rect x="0.5" y="0.5" width="799" height="449" rx="10" fill="none" stroke="${K.border}"/>
${K.dots.map((c, i) => `<circle cx="${30 + i * 24}" cy="30" r="7" fill="${c}"/>`).join("")}
<text x="400" y="35" text-anchor="middle" font-family="${M}" font-size="14" fill="${K.muted}">${esc(p.repo)}</text>
<g font-family="${M}" font-size="22" fill="${K.text}" xml:space="preserve">
${body}
</g>
</svg>
`;
}

// Screenshot runner (npx -p playwright node -e, as in build-mock). Renders at 1280x720 CSS px with DSF .625 → 800x450 PNG.
// A try "wins" when the captured viewport's mean luminance matches the wanted theme (decoded on about:blank, so no site CSP).
const SHOT = String.raw`
const [url, dark, light, plan] = process.argv.slice(1), path = require("path"), fs = require("fs");
const bin = process.env.PATH.split(path.delimiter).find((d) => d.includes("_npx"));
const { chromium } = require("module").createRequire(path.join(bin, "..", "x.js"))("playwright");
const PX = async (q, ...bufs) => q.evaluate(async (b64s) => {
  const px = await Promise.all(b64s.map(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode();
    const c = document.createElement("canvas"); c.width = 80; c.height = 45; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 80, 45); return x.getImageData(0, 0, 80, 45).data; }));
  const L = (d, k) => (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255;
  let s = 0; for (let k = 0; k < px[0].length; k += 4) s += px.length > 1 ? Math.abs(L(px[0], k) - L(px[1], k)) : L(px[0], k);
  return s / (px[0].length / 4);
}, bufs.map((b) => b.toString("base64")));
(async () => {
  const b = await chromium.launch(), q = await b.newPage(), res = {}, P = JSON.parse(plan), got = {};
  for (const [scheme, out] of [["dark", dark], ["light", light]]) {
    if (!P[scheme]) { res[scheme] = null; continue; }
    let first;
    for (const [how, ls, click] of P[scheme]) {
      const c = await b.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.625 });
      try {
        if (ls) await c.addInitScript((kv) => { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); }, ls);
        const p = await c.newPage();
        await p.goto(url, { waitUntil: "load", timeout: 60000 }); await p.waitForTimeout(3000);
        if (click) { await p.click(click, { timeout: 5000 }); await p.waitForTimeout(800); }
        const buf = await p.screenshot(); first ??= buf;
        if ((await PX(q, buf) < 0.45) === (scheme === "dark")) { got[scheme] = buf; res[scheme] = how; break; }
      } catch (e) { console.error(how + ": " + e.message.split("\n")[0]); } finally { await c.close(); }
    }
    if (!got[scheme] && scheme === "dark" && first) { got.dark = first; res.dark = "site default (light only)"; }
    if (!got[scheme] && scheme === "light") res.light = null;
  }
  if (got.light && got.dark && await PX(q, got.dark, got.light) < 0.02) { delete got.light; res.light = null; }
  for (const [s, f] of [["dark", dark], ["light", light]]) if (got[s]) fs.writeFileSync(f, got[s]);
  await b.close(); console.log(JSON.stringify(res));
})().catch((e) => { console.error(e.message); process.exit(1); });`;
const KEYS = ["theme", "color-theme", "vite-ui-theme", "chakra-ui-color-mode", "mantine-color-scheme"];
const tries = (o, s) => [["prefers-color-scheme"], ...(o === "auto" || o == null ? KEYS.map((k) => [`localStorage ${k}`, { [k]: s }])
  : o.localStorage ? [[`localStorage ${Object.keys(o.localStorage)}`, Object.fromEntries(Object.entries(o.localStorage).map(([k, v]) => [k, String(v).replace(/light|dark/g, s)]))]]
  : o.click ? [[`click ${o.click}`, null, o.click]] : [])];
const plan = (p) => ({ dark: tries(p.shot_light, "dark"), light: p.shot_light === false ? null : tries(p.shot_light, "light") });
if (a.plan) {
  for (const p of C.projects || []) {
    const pl = p.demo && plan(p);
    console.log(`${p.repo}: ${!pl ? "svg" : `dark [${pl.dark.map(([h]) => h).join(", ")}] · light ${pl.light ? `[${pl.light.map(([h]) => h).join(", ")}]` : "skipped (shot_light:false)"}`}`);
  }
  process.exit(0);
}

let fails = 0;
for (const p of C.projects || []) {
  if (!p.repo) continue;
  const base = join(out, safe(p.repo));
  try {
    if (light) {
      if (existsSync(base + ".png")) continue; // screenshots: the dark run already wrote <repo>-light.png
      write(base + "-light.svg", svgThumb(p));
      continue;
    }
    if (p.demo && /^https?:\/\//.test(p.demo)) {
      pw ??= works("npx", ["-y", "playwright", "--version"]);
      if (pw) {
        try {
          const r = JSON.parse(execFileSync("npx", ["-y", "-p", "playwright", "node", "-e", SHOT, p.demo, base + ".png", base + "-light.png", JSON.stringify(plan(p))],
            { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 600000 }).trim().split("\n").at(-1));
          if (!r.dark) throw new Error("no capture");
          for (const f of [base + ".svg", base + "-light.svg", ...(r.light ? [] : [base + "-light.png"])]) if (existsSync(f)) rmSync(f);
          console.log(`${base}.png (${p.demo}) dark: ${r.dark} · light: ${r.light || "single-theme demo, no light variant"}`);
          continue;
        } catch { console.error(`screenshot failed for ${p.demo} → SVG fallback`); }
      }
    }
    if (existsSync(base + ".png")) { console.log(`${base}.png kept (existing screenshot)`); continue; }
    write(base + ".svg", svgThumb(p));
  } catch (e) { fails++; console.error(`${p.repo}: ${e.message}`); }
}
if (fails) console.error(`${fails} project(s) failed`);
