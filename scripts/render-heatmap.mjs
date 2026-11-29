#!/usr/bin/env node
// Render contribution JSON → animated terminal-style heatmap SVG.
import { args, esc, readJSON, write, palette } from "./_lib.mjs";

const a = args(`
Usage: node render-heatmap.mjs --data data/github.json --style square|glyph --theme dark|light|light-warm|light-cool [--prompt "<data.user>@github"] [--out assets/heatmap[-glyph][-sm]-<dark|light>.svg] [--static] [--compact]
--static: no animation, settled end state.
--compact: the year wrapped into two 27-week bands (266 wide) for the mobile stack (compose-row.mjs).`, ["data"]);
const style = a.style || "square", theme = a.theme || "dark", STATIC = !!a.static, CMP = !!a.compact;
if (!["square", "glyph"].includes(style)) throw new Error("--style square|glyph");
const K = palette(theme);
const data = readJSON(a.data);
const OUT = typeof a.out === "string" ? a.out : `assets/${style === "glyph" ? "heatmap-glyph" : "heatmap"}${CMP ? "-sm" : ""}-${theme === "dark" ? "dark" : "light"}.svg`;
const PROMPT = typeof a.prompt === "string" ? a.prompt : `${data.user}@github`;

const T = { bg: K.card, border: K.frame ? K.border : null, text: K.text, muted: K.muted, user: K.ac, cur: K.cursor, flash: K.flash,
  lv: K.heat, empty: `fill="${K.heat[0]}"${K.cell_stroke ? ` stroke="${K.cell_stroke}" stroke-width=".8"` : ""}`, gl: K.glyph };
const GLYPH = ".:+#@", SCR = ["#", "%", "&amp;", "*", "+", "=", "?", "@", ":"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const start = new Date(data.start + "T00:00:00Z");
const dateAt = (k) => new Date(start.getTime() + k * 864e5);
const n = data.counts.length; // calendar ends at today; k >= n is future
const cellFill = (l) => (l === 0 ? T.empty : `fill="${T.lv[l]}"`);
const f = (x) => +x.toFixed(3);
// Layout: BW weeks per band; compact stacks two bands BH apart. Full layout = one 53-week band (470×200).
const BW = CMP ? 27 : 53, BH = 76, W = CMP ? 266 : 470, LX = CMP ? 148 : 330;
const at = (col, row) => [34 + (col % BW) * 8, 50 + Math.floor(col / BW) * BH + row * 8];

// Month labels: first week whose month differs from previous; drop labels that would collide.
const months = [];
for (let c = 0, prev = -1; c < 53; c++) {
  const m = dateAt(c * 7).getUTCMonth();
  if (c % BW === 0) prev = -1; // each band opens with a label
  if (m !== prev && (!months.length || c % BW === 0 || c - months.at(-1).c >= 3)) months.push({ c, m });
  prev = m;
}

let cells = "";
for (let k = 0; k < 53 * 7; k++) {
  const col = Math.floor(k / 7), row = k % 7, [x, y] = at(col, row);
  const d = f(0.3 + (col + row * 1.6) * 0.022);
  if (k >= n) {
    if (style === "square") cells += `<rect x="${x}" y="${y}" width="7" height="7" rx="1.5" ${T.empty}/>`;
    continue;
  }
  const l = +data.levels[k] || 0;
  if (STATIC) {
    cells += style === "square" ? `<rect x="${x}" y="${y}" width="7" height="7" rx="1.5" ${cellFill(l)}/>`
      : `<text x="${x + 3.5}" y="${y + 6.5}" fill="${T.gl[l]}">${GLYPH[l]}</text>`;
  } else if (style === "square") {
    cells += `<rect class="c" x="${x}" y="${y}" width="7" height="7" rx="1.5" ${cellFill(l)} style="animation-delay:${d}s"/>`;
    if (l) cells += `<rect class="f" x="${x}" y="${y}" width="7" height="7" rx="1.5" fill="${T.flash}" style="animation-delay:${d}s"/>`;
  } else {
    const tx = x + 3.5, ty = y + 6.5, s1 = SCR[k % 9], s2 = SCR[(k * 7 + 3) % 9];
    const on = (t) => `<set attributeName="opacity" to="1" begin="${t}s"/>`, off = (t) => `<set attributeName="opacity" to="0" begin="${t}s"/>`;
    cells += `<g transform="translate(${tx} ${ty})" fill="${T.gl[l]}">` +
      `<text opacity="0">${s1}${on(d)}${off(f(d + 0.08))}</text>` +
      `<text opacity="0">${s2}${on(f(d + 0.08))}${off(f(d + 0.16))}</text>` +
      `<text opacity="0">${GLYPH[l]}${on(f(d + 0.16))}</text></g>`;
  }
}

const LY = CMP ? 192 : 127;
const legend = [0, 1, 2, 3, 4].map((l, i) => style === "square"
  ? `<rect x="${LX + 28 + i * 9}" y="${LY}" width="7" height="7" rx="1.5" ${cellFill(l)}/>`
  : `<text x="${LX + 31.5 + i * 9}" y="${LY + 7}" font-size="9" font-weight="700" text-anchor="middle" fill="${T.gl[l]}">${GLYPH[l]}</text>`).join("");

const bd = new Date(data.best.date + "T00:00:00Z");
const parts = [`${data.total} contributions`, data.streak.current ? `${data.streak.current}d streak` : `longest streak ${data.streak.longest}d`,
  data.best.count && `best ${data.best.count} on ${MON[bd.getUTCMonth()]} ${bd.getUTCDate()}`].filter(Boolean);
const stats = CMP ? parts.map((s) => `# ${s}`) : [`# ${parts.join(" · ")}`]; // compact: one fact per line
const SY = LY + 33, PY = SY + (stats.length - 1) * 14 + 25, H = PY + 15; // full: 160 / 185 / 200

const css = style === "square"
  ? `.c{transform-box:fill-box;transform-origin:center;animation:pop .56s cubic-bezier(.34,1.56,.64,1) both}.f{opacity:0;animation:flash .56s ease-out forwards}@keyframes pop{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}@keyframes flash{0%{opacity:0}30%{opacity:.9}100%{opacity:0}}@media (prefers-reduced-motion:reduce){*{animation:none!important}.f{display:none}}`
  : `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
const prompt = (cmd) => `<tspan fill="${T.user}">${esc(PROMPT)}</tspan><tspan fill="${T.muted}"> ~ % </tspan>${cmd ? `<tspan fill="${T.text}">${cmd}</tspan>` : ""}`;
const cursorX = f(16 + ([...PROMPT].length + 5) * 6.02 + 1); // 10px mono ≈ 6.02px/char

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"${theme === "dark" ? "" : ` data-theme="${theme}"`} role="img" aria-label="${esc(`${data.total} GitHub contributions in the last year by ${data.user}`)}">
${STATIC ? "" : `<style>${css}</style>\n`}<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${T.bg}"${T.border ? ` stroke="${T.border}"` : ""}/>
<g font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10">
<text x="16" y="24" xml:space="preserve">${prompt("git contrib --past-year")}</text>
<g fill="${T.muted}">${months.map(({ c, m }) => `<text x="${at(c, 0)[0]}" y="${at(c, 0)[1] - 6}">${MON[m]}</text>`).join("")}${(CMP ? [0, BW] : [0]).map((c) => { const y = at(c, 0)[1]; return `<text x="8" y="${y + 16}">Mon</text><text x="8" y="${y + 32}">Wed</text><text x="8" y="${y + 48}">Fri</text>`; }).join("")}
<text x="${LX}" y="${LY + 8}">Less</text><text x="${LX + 78}" y="${LY + 8}">More</text>
${stats.map((s, i) => `<text x="16" y="${SY + i * 14}">${s}</text>`).join("")}</g>
${legend}
<g${style === "glyph" ? ' font-size="9" font-weight="700" text-anchor="middle"' : ""}>${cells}</g>
<text x="16" y="${PY}" xml:space="preserve">${prompt("")}</text>
<rect x="${cursorX}" y="${PY - 9}" width="6" height="11" fill="${T.cur}">${STATIC ? "" : `<animate attributeName="opacity" values="1;0" dur="1s" repeatCount="indefinite"/>`}</rect>
</g></svg>
`;
write(OUT, svg);
