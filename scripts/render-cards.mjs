#!/usr/bin/env node
// Render one SVG card per config.projects entry: thumbnail + name + description + tag pills + footer.
// Desktop 415 visible (+8px transparent gutter → 423, two cards fill 846 with a 16px gap); --compact 300 for the mobile stack.
// Thumbs are inlined (GitHub's <img> sandbox never loads nested hrefs): SVG shots as namespaced nested <svg>, PNG shots as JPEG data URIs.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { args, esc, trunc, readJSON, tryJSON, write, palette, titlebar, MONO } from "./_lib.mjs";

const a = args(`
Usage: node render-cards.mjs --config profile.config.json [--audit data/audit.json] [--theme dark|light|light-warm|light-cool] [--compact] [--static]
       [--gutter auto|left|right|none] [--shots assets/shots] [--out-dir assets/cards] [--only <repo>]
Writes <out-dir>/<repo>[-sm][-light].svg. Thumb: <shots>/<repo>[-light].svg, else <repo>[-light].png (needs python3 + Pillow).
--gutter auto (default): even-indexed projects get the 8px gutter on the right, odd on the left (row = [card+g][g+card]).
All cards of a set share one height (max content), so rows align.`, ["config"]);
const theme = a.theme || "dark", STATIC = !!a.static, SM = !!a.compact, LIGHT = theme !== "dark";
const K = palette(theme), C = readJSON(a.config), AU = typeof a.audit === "string" ? tryJSON(a.audit) : null;
const SHOTS = typeof a.shots === "string" ? a.shots : "assets/shots", DIR = typeof a["out-dir"] === "string" ? a["out-dir"] : "assets/cards";
const G = typeof a.gutter === "string" ? a.gutter : "auto";
if (!["auto", "left", "right", "none"].includes(G)) throw new Error(`--gutter auto|left|right|none (got ${G})`);
const P = C.projects || [];
if (!P.length) throw new Error("config.projects is empty");
const f = (x) => +x.toFixed(2);
const repo = (n) => AU?.repos?.find((r) => r.name.toLowerCase() === n.toLowerCase()) || {};
const host = (u) => u.replace(/^https?:\/\//, "").replace(/\/+$/, "");

const VW = SM ? 300 : 415, TH = SM ? 169 : 233, BAR = K.frame ? 22 : 0, T0 = BAR ? BAR + 1 : 0, T = T0 + TH;
const DLINES = SM ? 3 : 2, DCOLS = Math.floor((VW - 32) / 7.22), FCOLS = Math.floor((VW - 32) / 6.02), NCOLS = Math.floor((VW - 32) / 8.43);

function wrap(s, cols, max) {
  const out = [""];
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const cur = out.at(-1), next = cur ? `${cur} ${w}` : w;
    if ([...next].length <= cols) out[out.length - 1] = next;
    else if (!cur) out[out.length - 1] = [...w].slice(0, cols).join("");
    else out.push(w);
  }
  if (out.length <= max) return { lines: out, cut: false };
  const last = [...out[max - 1]];
  return { lines: [...out.slice(0, max - 1), (last.length >= cols ? last.slice(0, cols - 1) : last).join("").replace(/[\s·—,:;]+$/, "") + "…"], cut: true };
}
// Tag pills (10px, same look as the terminal CTA pills), wrapped to the card width.
function pills(tags, y0) {
  let x = 16, y = y0, svg = "";
  for (const t of tags) {
    const w = f([...t].length * 6.02 + 12);
    if (x + w > VW - 16 && x > 16) (x = 16), (y += 24);
    svg += `<rect x="${x}" y="${y}" width="${w}" height="18" rx="4" fill="none" stroke="${K.border}"/><text x="${f(x + w / 2)}" y="${y + 12.5}" text-anchor="middle">${esc(t)}</text>`;
    x = f(x + w + 6);
  }
  return { svg, rows: tags.length ? (y - y0) / 24 + 1 : 0 };
}
const model = P.map((p) => {
  const r = repo(p.repo), d = p.outcome || p.description || r.description || "";
  const owner = p.owner || C.user;
  // Footer degrades: full → drop "github.com/" → drop language → truncate.
  const lang = r.language || p.tags?.[0], link = p.demo ? `↗ ${host(p.demo)}` : `github.com/${owner}/${p.repo}`;
  const star = r.stargazers_count ? `★ ${r.stargazers_count}` : null; // ★ 0 reads as a negative signal: omit
  const foot = [[lang, link], [lang, link.replace(/^github\.com\//, "")], [null, link.replace(/^github\.com\//, "")]]
    .map(([l, u]) => [star, l, u].filter(Boolean).join(" · ")).find((x) => [...x].length <= FCOLS);
  return { p, desc: d ? wrap(d.trim(), DCOLS, DLINES) : { lines: [], cut: false }, tags: (p.tags || []).slice(0, 6), foot: foot || trunc([star, link].filter(Boolean).join(" · "), FCOLS) };
});
// Shared height: name, max desc lines, max pill rows, footer pinned to the bottom.
const maxD = Math.max(...model.map((m) => m.desc.lines.length)), maxR = Math.max(...model.map((m) => pills(m.tags, 0).rows));
const NY = T + 28, DY = NY + 20, PY = DY + (maxD - 1) * 17 + 11, FY = PY + (maxR ? maxR * 24 - 6 : -12) + 22, H = FY + 16;

// --- thumbnail inlining (scoping logic copied from compose-row.mjs; that file is not a module) ---
function scopeCss(css, p, names) {
  const anim = (s) => s.replace(/(animation(?:-name)?\s*:)([^;}"]*)/g, (_, k, v) => k + v.replace(/[\w-]+/g, (w) => (names.has(w) ? `${p}-${w}` : w)));
  let out = "", i = 0;
  while (i < css.length) {
    const ob = css.indexOf("{", i);
    if (ob < 0) break;
    let d = 1, j = ob + 1;
    for (; d && j < css.length; j++) d += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
    const pre = css.slice(i, ob).trim(), body = css.slice(ob + 1, j - 1);
    if (pre.startsWith("@keyframes")) out += STATIC ? "" : `@keyframes ${p}-${pre.split(/\s+/)[1]}{${body}}`;
    else if (pre.startsWith("@")) out += STATIC && /reduced-motion/.test(pre) ? "" : `${pre}{${scopeCss(body, p, names).css}}`;
    else {
      const b = STATIC ? body.replace(/animation[\w-]*\s*:[^;}]*;?/g, "") : anim(body);
      if (b.trim()) out += `${pre.split(",").map((s) => `.${p} ${s.trim()}`).join(",")}{${b}}`;
    }
    i = j;
  }
  return { css: out, anim };
}
function svgThumb(file, x, y, w, h) {
  const src = readFileSync(file, "utf8"), p = "th";
  const open = src.match(/<svg\b[^>]*>/);
  if (!open) throw new Error(`${file}: no <svg>`);
  const attr = (k) => open[0].match(new RegExp(`\\s${k}="([^"]*)"`))?.[1];
  // render-shots.mjs output (800x450, its own dots at cy=30): crop its window chrome, the card already frames it.
  const shots = /<circle cx="30" cy="30" r="7"/.test(src) && /viewBox="0 0 800 450"/.test(open[0]);
  const vb = shots ? "36 48 720 405" : (attr("viewBox") || `0 0 ${attr("width")} ${attr("height")}`).trim();
  let inner = src.slice(open.index + open[0].length, src.lastIndexOf("</svg>"));
  const ids = new Set([...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const names = new Set([...inner.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  const { anim } = scopeCss("", p, names);
  // Shot background → card colour, so the pane reads as part of the card (dark shots match the page and lost the card edge).
  if (shots) inner = inner.replace(/<rect width="800" height="450" fill="[^"]*"\/>/, `<rect width="800" height="450" fill="${K.card}"/>`);
  if (STATIC) inner = inner.replace(/<(animate\w*|set)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/g, "");
  inner = inner
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, o, css, c) => ((css = scopeCss(css, p, names).css) ? o + css + c : ""))
    .replace(/<title>[\s\S]*?<\/title>/g, "")
    .replace(/\sid="([^"]+)"/g, ` id="${p}-$1"`)
    .replace(/url\(#([^)]+)\)/g, (m, id) => (ids.has(id) ? `url(#${p}-${id})` : m))
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, (m, k, id) => (ids.has(id) ? `${k}="#${p}-${id}"` : m))
    .replace(/\s(begin|end)="([^"]+)"/g, (m, k, v) => ` ${k}="${v.replace(/([\w-]+)\.(begin|end)\b/g, (q, id, e) => (ids.has(id) ? `${p}-${id}.${e}` : q))}"`)
    .replace(/\sstyle="([^"]*)"/g, (_, s) => (STATIC ? ` style="${s.replace(/animation[\w-]*\s*:[^;]*;?/g, "")}"` : ` style="${anim(s)}"`));
  return `<svg class="${p}" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner.trim()}</svg>`;
}
const PY_JPEG = `import sys,io,base64
from PIL import Image,ImageOps
im=Image.open(sys.argv[1]).convert("RGB");im=ImageOps.fit(im,(int(sys.argv[2]),int(sys.argv[3])),Image.LANCZOS)
for q in (82,76,70,64,58):
  b=io.BytesIO();im.save(b,"JPEG",quality=q,optimize=True,progressive=True);s=base64.b64encode(b.getvalue())
  if len(s)<int(sys.argv[4]) or q==58: break
sys.stdout.write(str(q)+" "+s.decode())`;
function pngThumb(file, x, y, w, h) {
  const [q, b64] = execFileSync("python3", ["-c", PY_JPEG, file, String(VW * 2), String(Math.round(TH * 2)), "132000"], { encoding: "utf8", maxBuffer: 64 << 20 }).split(" ");
  if (+q !== 82) console.warn(`${file}: JPEG quality ${q} to stay under the card budget`);
  return `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="data:image/jpeg;base64,${b64}"/>`;
}
function thumb(name, x, y) {
  const pick = (ext) => [LIGHT && join(SHOTS, `${name}-light.${ext}`), join(SHOTS, `${name}.${ext}`)].find((q) => q && existsSync(q));
  const s = pick("svg"), png = !s && pick("png");
  if (s) return { src: s, svg: svgThumb(s, x, y, VW, TH) };
  if (png) return { src: png, svg: pngThumb(png, x, y, VW, TH) };
  console.warn(`no thumbnail for ${name} in ${SHOTS} (blank slot)`);
  return { src: null, svg: `<rect x="${x}" y="${y}" width="${VW}" height="${TH}" fill="${K.page}"/>` };
}

const only = typeof a.only === "string" ? a.only.toLowerCase() : null;
let n = 0;
model.forEach((m, i) => {
  const { p } = m;
  if (only && p.repo.toLowerCase() !== only) return;
  n++;
  const g = SM || G === "none" ? "none" : G === "auto" ? (i % 2 ? "left" : "right") : G;
  const GX = g === "left" ? 8 : 0, W = VW + (g === "none" ? 0 : 8);
  const th = thumb(p.repo, GX, T0);
  if (m.desc.cut) console.warn(`${p.repo}: description truncated to ${DLINES} line(s)`);
  const pl = pills(m.tags, PY);
  const top = `M${GX} 6A6 6 0 0 1 ${GX + 6} 0H${GX + VW - 6}A6 6 0 0 1 ${GX + VW} 6V${T}H${GX}Z`;
  const content = `<g clip-path="url(#c)">${th.svg}</g>
<path d="M${GX} ${T + 0.5}H${GX + VW}" stroke="${K.border}"/>
<g transform="translate(${GX} 0)" font-family="${MONO}">
<text x="16" y="${NY}" font-size="14" font-weight="700" fill="${K.text}">${esc(trunc(p.repo, NCOLS))}</text>
<g font-size="12" fill="${K.muted}">${m.desc.lines.map((l, k) => `<text x="16" y="${DY + k * 17}">${esc(l)}</text>`).join("")}</g>
<g font-size="10" fill="${K.ac}">${pl.svg}</g>
<text x="16" y="${FY}" font-size="10" fill="${K.muted}">${esc(m.foot)}</text>
</g>`;
  const label = `${p.repo}: ${m.p.outcome || m.p.description || repo(p.repo).description || ""}`.trim();
  const css = STATIC ? "" : `<style>.e{animation:fade .3s cubic-bezier(.2,.7,.2,1) both}@keyframes fade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.e{animation:none!important}}</style>\n`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-theme="${theme}" data-variant="card" data-compact="${SM}" data-repo="${esc(p.repo)}" data-gutter="${g}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
${css}<defs><clipPath id="c">${BAR ? `<rect x="${GX}" y="${T0}" width="${VW}" height="${TH}"/>` : `<path d="${top}"/>`}</clipPath></defs>
<g${STATIC ? "" : ' class="e"'}>
${BAR ? `<rect x="${GX + 0.5}" y=".5" width="${VW - 1}" height="${H - 1}" rx="6" fill="${K.card}"/>
<g transform="translate(${GX} 0)">${titlebar(K, VW, BAR, p.repo)}</g>` : `<rect x="${GX}" width="${VW}" height="${H}" rx="6" fill="${K.card}"/>`}
${content}${BAR ? `\n<rect x="${GX + 0.5}" y=".5" width="${VW - 1}" height="${H - 1}" rx="6" fill="none" stroke="${K.border}"/>` : ""}
</g>
</svg>
`;
  write(join(DIR, `${p.repo}${SM ? "-sm" : ""}${LIGHT ? "-light" : ""}.svg`), svg);
  console.log(`  ${p.repo}: ${W}x${H} thumb=${th.src || "none"} desc=${m.desc.lines.length}l`);
});
if (only && !n) throw new Error(`--only ${a.only}: not in config.projects`);
