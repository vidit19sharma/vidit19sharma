#!/usr/bin/env node
// Render contribution JSON → terminal-style trailing-12-month bar card (846 wide).
import { args, esc, readJSON, write, palette, titlebar, MONO } from "./_lib.mjs";

const a = args(`
Usage: node render-activity.mjs --data data/github.json [--theme dark|light|light-warm|light-cool] [--prompt "<data.user>@github"] [--static] [--out assets/activity[-light].svg]
Bars = calendar-month sums of data.counts (12 months ending with the current month); total = data.total (GraphQL).
--static: no animation, settled end state.`, ["data"]);
const theme = a.theme || "dark", STATIC = !!a.static;
const K = palette(theme);
const data = readJSON(a.data);
const OUT = typeof a.out === "string" ? a.out : `assets/activity${theme === "dark" ? "" : "-light"}.svg`;
const PROMPT = typeof a.prompt === "string" ? a.prompt : `${data.user}@github`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const f = (x) => +x.toFixed(2);

// 12 month buckets ending with the month of the last calendar day (= today).
const start = Date.parse(data.start + "T00:00:00Z"), n = data.counts.length;
const last = new Date(start + (n - 1) * 864e5);
const months = Array.from({ length: 12 }, (_, j) => {
  const d = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - 11 + j, 1));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), sum: 0 };
});
data.counts.forEach((c, k) => {
  const d = new Date(start + k * 864e5);
  const b = months.find((x) => x.y === d.getUTCFullYear() && x.m === d.getUTCMonth());
  if (b) b.sum += +c || 0;
});
const max = Math.max(1, ...months.map((x) => x.sum));
const bi = months.reduce((b, x, i) => (x.sum > months[b].sum ? i : b), 0);
const active = data.counts.filter((c) => c > 0).length;

const BAR = K.frame ? 22 : 0, H = 214 + BAR, W = 846;
const BW = 46, GAP = 16, MAXH = 90, BASE = 150, X0 = (W - (12 * BW + 11 * GAP)) / 2;
const CH = 6.62; // 11px mono ≈ 6.62px/char

let bars = "", vals = "", labels = "";
months.forEach((x, i) => {
  const bx = X0 + i * (BW + GAP), h = x.sum ? Math.max(2, f((x.sum / max) * MAXH)) : 0, best = i === bi && x.sum > 0;
  const d = STATIC ? "" : ` style="animation-delay:${i * 60}ms"`, dv = STATIC ? "" : ` style="animation-delay:${f(0.8 + i * 0.06)}s"`;
  if (h) bars += `<rect class="g" x="${bx}" y="${f(BASE - h)}" width="${BW}" height="${h}" rx="2" fill="${best ? K.heat[4] : K.heat[3]}"${d}/>`;
  vals += `<text class="v" x="${bx + BW / 2}" y="${f(BASE - h - 5)}" fill="${best ? K.ac2 : K.muted}"${best ? ' font-weight="700"' : ""}${dv}>${x.sum}</text>`;
  labels += `<text x="${bx + BW / 2}" y="166" fill="${best ? K.ac2 : K.muted}">${MON[x.m]}</text>`;
});

// Total count-up: 11 discrete <text> (0..100%) switched by SMIL <set>; CSS can't change text content.
const T = data.total, NX = f(16 + (2 + String(T).length) * CH);
const steps = STATIC ? [] : Array.from({ length: 10 }, (_, i) => Math.round((T * i) / 10));
const at = (i) => f(0.2 + i * 0.13);
const count = steps.map((v, i) => `<text class="n" x="${NX}" y="188" text-anchor="end" fill="${K.text}" opacity="0"><set attributeName="opacity" to="1" begin="${at(i)}s" fill="freeze"/><set attributeName="opacity" to="0" begin="${at(i + 1)}s" fill="freeze"/>${v}</text>`).join("") +
  `<text class="z" x="${NX}" y="188" text-anchor="end" fill="${K.text}"${STATIC ? "" : ` opacity="0"><set attributeName="opacity" to="1" begin="${at(10)}s" fill="freeze"/`}>${T}</text>`;
const bd = new Date(data.best.date + "T00:00:00Z");
const rest = ` contributions · ${active} active days · ${data.streak.current ? `${data.streak.current}d streak` : `longest streak ${data.streak.longest}d`}` +
  (data.best.count ? ` · best ${data.best.count} on ${MON[bd.getUTCMonth()]} ${bd.getUTCDate()}` : "");
const prompt = (cmd) => `<tspan fill="${K.ac}">${esc(PROMPT)}</tspan><tspan fill="${K.muted}"> ~ % </tspan>${cmd ? `<tspan fill="${K.text}">${cmd}</tspan>` : ""}`;
const cursorX = f(16 + ([...PROMPT].length + 5) * CH + 1);

const css = STATIC ? "" : `<style>.g{transform-box:fill-box;transform-origin:bottom;animation:grow .8s cubic-bezier(.2,.7,.2,1) both}.v{animation:fade .3s ease-out both}@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}@keyframes fade{from{opacity:0}}@media (prefers-reduced-motion:reduce){.g,.v{animation:none!important;opacity:1!important;transform:none!important}.n{display:none}.z{opacity:1!important}}</style>\n`;
const label = `${T} GitHub contributions in the last year by ${data.user}; busiest month ${MON[months[bi].m]} (${months[bi].sum})`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-theme="${theme}" data-months="12" role="img" aria-label="${esc(label)}">
${css}${BAR ? `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${K.card}" stroke="${K.border}"/>
${titlebar(K, W, BAR, "shortlog — zsh")}
<g transform="translate(0 ${BAR})">` : `<rect width="${W}" height="${H}" rx="6" fill="${K.card}"/>`}
<g font-family="${MONO}" font-size="11">
<text x="16" y="24" xml:space="preserve">${prompt("git shortlog --since=1.year --by-month")}</text>
<path d="M${X0 - 8} ${BASE + 0.5}H${W - X0 + 8}" stroke="${K.border}"/>
<g>${bars}</g>
<g font-size="10" text-anchor="middle">${vals}</g>
<g text-anchor="middle">${labels}</g>
<g fill="${K.muted}"><text x="16" y="188">#</text>${count}<text x="${NX}" y="188" xml:space="preserve">${esc(rest)}</text></g>
<text x="16" y="206" xml:space="preserve">${prompt("")}</text>
<rect x="${cursorX}" y="197" width="7" height="12" fill="${K.cursor}">${STATIC ? "" : `<animate attributeName="opacity" values="1;0" dur="1s" repeatCount="indefinite"/>`}</rect>
</g>${BAR ? "</g>" : ""}
</svg>
`;
write(OUT, svg);
