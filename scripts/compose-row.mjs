#!/usr/bin/env node
// Inline card SVGs into one SVG (side by side, or stacked for mobile). GitHub's <img> sandbox never loads a nested
// <image href>, so children are inlined as nested <svg> with ids, url(#…), <style> selectors and @keyframes namespaced.
import { readFileSync } from "node:fs";
import { args, write } from "./_lib.mjs";

const a = args(`
Usage: node compose-row.mjs --out assets/row-stats.svg [--layout row|stack] [--gap 16] [--fit 846] <a.svg> <b.svg> [...]
row  : natural sizes, top-aligned, gap between (desktop row); --fit scales the whole row to that outer width.
stack: one per line, each scaled to the widest child's width (mobile; pair with render-heatmap --compact).`, ["out"]);
const files = [];
for (let i = 2, v = process.argv; i < v.length; i++) v[i].startsWith("--") ? (v[i + 1] && !v[i + 1].startsWith("--") && i++) : files.push(v[i]);
if (files.length < 2) throw new Error("need at least two SVG files");
const layout = a.layout === "stack" ? "stack" : "row", GAP = +(a.gap ?? 16);

function scopeCss(css, p, names) {
  const anim = (s) => s.replace(/(animation(?:-name)?\s*:)([^;}"]*)/g, (_, k, v) => k + v.replace(/[\w-]+/g, (w) => (names.has(w) ? `${p}-${w}` : w)));
  let out = "", i = 0;
  while (i < css.length) {
    const ob = css.indexOf("{", i);
    if (ob < 0) break;
    let d = 1, j = ob + 1;
    for (; d && j < css.length; j++) d += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
    const pre = css.slice(i, ob).trim(), body = css.slice(ob + 1, j - 1);
    if (pre.startsWith("@keyframes")) out += `@keyframes ${p}-${pre.split(/\s+/)[1]}{${body}}`;
    else if (pre.startsWith("@")) out += `${pre}{${scopeCss(body, p, names).css}}`;
    else out += `${pre.split(",").map((s) => `.${p} ${s.trim()}`).join(",")}{${anim(body)}}`;
    i = j;
  }
  return { css: out, anim };
}

const kids = files.map((file, n) => {
  const src = readFileSync(file, "utf8"), p = `ngp${n}`;
  const open = src.match(/<svg\b[^>]*>/);
  if (!open) throw new Error(`${file}: no <svg>`);
  const attr = (k) => open[0].match(new RegExp(`\\s${k}="([^"]*)"`))?.[1];
  const vb = (attr("viewBox") || `0 0 ${attr("width")} ${attr("height")}`).trim().split(/[\s,]+/).map(Number);
  const w = parseFloat(attr("width") ?? vb[2]), h = parseFloat(attr("height") ?? vb[3]);
  let inner = src.slice(open.index + open[0].length, src.lastIndexOf("</svg>"));
  const ids = new Set([...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const names = new Set([...inner.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  const { anim } = scopeCss("", p, names);
  inner = inner
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, o, css, c) => o + scopeCss(css, p, names).css + c)
    .replace(/\sid="([^"]+)"/g, ` id="${p}-$1"`)
    .replace(/url\(#([^)]+)\)/g, (m, id) => (ids.has(id) ? `url(#${p}-${id})` : m))
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, (m, k, id) => (ids.has(id) ? `${k}="#${p}-${id}"` : m))
    .replace(/\s(begin|end)="([^"]+)"/g, (m, k, v) => ` ${k}="${v.replace(/([\w-]+)\.(begin|end)\b/g, (x, id, e) => (ids.has(id) ? `${p}-${id}.${e}` : x))}"`)
    .replace(/\sstyle="([^"]*)"/g, (_, s) => ` style="${anim(s)}"`);
  const keep = [...open[0].matchAll(/\s([\w:-]+)="([^"]*)"/g)].filter(([, k]) => !/^(xmlns(:\w+)?|width|height|viewBox|role|aria-label|x|y|class)$/.test(k)).map(([m]) => m).join("");
  return { p, w, h, vb, inner, keep, label: attr("aria-label") || "", xlink: /xlink:/.test(inner) };
});

let W, H, x = 0, y = 0;
const placed = kids.map((k) => {
  let pw = k.w, ph = k.h;
  if (layout === "stack") { const mw = Math.max(...kids.map((c) => c.w)); ph = +(k.h * (mw / k.w)).toFixed(2); pw = mw; }
  const at = { ...k, x, y, pw, ph };
  if (layout === "stack") y += ph + GAP; else x += pw + GAP;
  return at;
});
if (layout === "stack") { W = Math.max(...placed.map((k) => k.pw)); H = +(y - GAP).toFixed(2); }
else { W = x - GAP; H = Math.max(...placed.map((k) => k.ph)); }
// --fit (row only): uniform scale so the row lines up with full-width cards above/below it.
const s = layout === "row" && a.fit ? +a.fit / W : 1;
const [FW, FH] = [W * s, H * s].map((n) => +n.toFixed(2));

// labels are already attribute-escaped in the sources
const label = kids.map((k) => k.label).filter(Boolean).join(" | ");
write(a.out, `<svg xmlns="http://www.w3.org/2000/svg"${kids.some((k) => k.xlink) ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ""} width="${FW}" height="${FH}" viewBox="0 0 ${FW} ${FH}" data-layout="${layout}"${s !== 1 ? ` data-fit="${a.fit}"` : ""} role="img" aria-label="${label}">
${s !== 1 ? `<g transform="scale(${+s.toFixed(6)})">\n` : ""}${placed.map((k) => `<svg class="${k.p}" x="${k.x}" y="${k.y}" width="${k.pw}" height="${k.ph}" viewBox="${k.vb.join(" ")}"${k.keep}>${k.inner}</svg>`).join("\n")}${s !== 1 ? "\n</g>" : ""}
</svg>
`);
