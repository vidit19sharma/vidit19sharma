#!/usr/bin/env node
// Render the about.md tile that sits beside the ASCII portrait (554 wide) or in the mobile stack (--compact, 300 wide).
import { args, esc, readJSON, tryJSON, write, palette, titlebar, MONO } from "./_lib.mjs";
import { aboutBullets } from "./_about.mjs";

const a = args(`
Usage: node render-about.mjs --config profile.config.json [--audit data/audit.json] [--data data/github.json] [--theme dark|light|light-warm|light-cool] [--compact] [--static] [--out assets/about[-sm][-light].svg]
Desktop: 554x300 (dark) / 554x322 (light, about.md titlebar), matching ascii-portrait*.svg; bullets that don't fit are dropped, type never shrinks.
--compact: 300 wide, height auto. Bullets from config.about[] or derived (see _about.mjs). --static: settled, no animation.`, ["config"]);
const theme = a.theme || "dark", STATIC = !!a.static, SM = !!a.compact;
const K = palette(theme), C = readJSON(a.config);
const A = typeof a.audit === "string" ? tryJSON(a.audit) : null, D = typeof a.data === "string" ? tryJSON(a.data) : null;
const OUT = typeof a.out === "string" ? a.out : `assets/about${SM ? "-sm" : ""}${theme === "dark" ? "" : "-light"}.svg`;
const P = C.handle_prompt || `${C.user}@github`;
const f = (x) => +x.toFixed(2);

const W = SM ? 300 : 554, BAR = K.frame ? 22 : 0;
const FS = SM ? 12 : 13, CW = FS * 0.602, LH = SM ? 17 : 19, MAXL = SM ? 3 : 2;
const TX = SM ? 36 : 40, cols = Math.floor((W - 16 - TX) / CW);
// Greedy word wrap to `cols`; overflow past `max` lines ends in "…".
function wrap(s, max) {
  const out = [""];
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const cur = out.at(-1), next = cur ? `${cur} ${w}` : w;
    if ([...next].length <= cols) out[out.length - 1] = next;
    else if (!cur) out[out.length - 1] = [...w].slice(0, cols).join("");
    else out.push(w);
  }
  if (out.length <= max) return out;
  const last = [...out[max - 1]];
  return [...out.slice(0, max - 1), (last.length >= cols ? last.slice(0, cols - 1) : last).join("").replace(/[\s·—,]+$/, "") + "…"];
}
const host = (u) => u.replace(/^https?:\/\//, "").replace(/\/+$/, "");
// Runs: bold project names, muted URL host (shown, not clickable).
function line(s, b) {
  let h = esc(s);
  const hs = b.href && esc(host(b.href));
  for (const n of b.strong || []) h = h.replace(new RegExp(`(^|[\\s(])(${esc(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?=$|[\\s,.)])`), `$1<tspan font-weight="700">$2</tspan>`);
  if (hs && h.includes(hs)) h = h.replace(hs, `<tspan fill="${K.muted}">${hs}</tspan>`);
  return h;
}
const items = aboutBullets({ config: C, audit: A, data: D }).map((b) => {
  const text = b.href && !b.text.includes(host(b.href)) ? `${b.text} → ${host(b.href)}` : b.text;
  return { ...b, href: b.href, lines: wrap(text, MAXL) };
});

// Fixed desktop height: drop trailing bullets that don't fit; spread the slack into the gaps (10..26px).
const TOP = 52, BOT = 52, H0 = SM ? 0 : 300;
const need = (n, gap) => items.slice(0, n).reduce((s, b) => s + b.lines.length * LH, 0) + Math.max(0, n - 1) * gap;
let n = items.length;
if (!SM) while (n > 1 && TOP + need(n, 10) + BOT > H0) n--;
const shown = items.slice(0, n);
const GAP = SM ? 10 : Math.min(26, Math.max(10, f((H0 - TOP - BOT - need(n, 0)) / Math.max(1, n))));
if (n < items.length) console.warn(`about: dropped ${items.length - n} bullet(s) to fit ${W}x${H0}: ${items.slice(n).map((b) => b.text).join(" | ")}`);

const dl = (i) => (STATIC ? "" : ` class="e" style="animation-delay:${f(0.07 * i)}s"`);
let y = TOP - LH + FS, body = "", k = 1;
for (const b of shown) {
  y += LH;
  body += `<g${dl(k++)}>${b.emoji ? `<text x="16" y="${y}">${esc(b.emoji)}</text>` : ""}${b.lines.map((l, i) => `<text x="${TX}" y="${y + i * LH}" xml:space="preserve">${line(l, b)}</text>`).join("")}</g>\n`;
  y += (b.lines.length - 1) * LH + GAP;
}
const H = (SM ? Math.ceil(y - GAP + BOT) : H0) + BAR, PY = H - BAR - 20;
const CX = f(16 + ([...P].length + 5) * 7.22 + 1);
const label = `about.md: ${shown.map((b) => b.text).join("; ")}`;
const css = STATIC ? "" : `<style>.e{animation:rise .4s cubic-bezier(.2,.7,.2,1) both}@keyframes rise{from{opacity:0;transform:translateY(6px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>\n`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-theme="${theme}" data-variant="about" data-compact="${SM}" data-bullets="${n}" role="img" aria-label="${esc(label)}">
<title>${esc(label)}</title>
${css}${BAR ? `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${K.card}" stroke="${K.border}"/>
${titlebar(K, W, BAR, "about.md")}
<g transform="translate(0 ${BAR})">` : `<rect width="${W}" height="${H}" rx="6" fill="${K.card}"/>`}
<g font-family="${MONO}" font-size="12">
<text${dl(0)} x="16" y="24" xml:space="preserve"><tspan fill="${K.ac}">${esc(P)}</tspan><tspan fill="${K.muted}"> ~ % </tspan><tspan fill="${K.text}">cat about.md</tspan></text>
<g${dl(k)}><text x="16" y="${PY}" xml:space="preserve"><tspan fill="${K.ac}">${esc(P)}</tspan><tspan fill="${K.muted}"> ~ % </tspan></text><rect x="${CX}" y="${PY - 10}" width="7" height="13" fill="${K.cursor}"/></g>
</g>
<g font-family="${MONO}" font-size="${FS}" fill="${K.text}">
${body}</g>${BAR ? "</g>" : ""}
</svg>
`;
write(OUT, svg);
