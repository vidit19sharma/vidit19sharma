#!/usr/bin/env node
// Render the README hero SVG from profile.config.json.
import { args, esc, trunc, readJSON, write, palette } from "./_lib.mjs";

const a = args(`
Usage: node render-hero.mjs --config profile.config.json [--template session|masthead] [--theme dark|light|light-warm|light-cool] [--out assets/hero[-sm][-light].svg] [--static] [--compact]
--static: no animation, settled end state (fully typed, cursor shown).
--compact: 300-wide mobile version (same template, stacked layout, typing done in < 4s).
session : terminal window (whoami → name, cat role.txt → tagline, ls ~/projects → featured repos)
masthead: editorial header (kicker, hairline, big name, tagline, stack column)`, ["config"]);
const theme = a.theme || "dark", STATIC = !!a.static, SM = !!a.compact;
const P0 = palette(theme);
const OUT = typeof a.out === "string" ? a.out : `assets/hero${SM ? "-sm" : ""}${theme === "dark" ? "" : "-light"}.svg`;
// Geometry, timing and text are theme-independent; light only adds a tinted titlebar strip (bar != card).
const K = { win: P0.card, page: P0.page, bd: P0.border, tx: P0.text, hi: P0.hi || P0.text, mu: P0.muted, sub: P0.sub || P0.muted, ac: P0.ac, cur: P0.cursor, bar: P0.bar, dots: P0.dots };
const C = readJSON(a.config), tpl = a.template || "session";
const featured = (C.projects || []).slice(0, 3).map((p) => p.repo);
const stack = (C.stack || []).slice(0, 3);
const f = (x) => +x.toFixed(2);
const dl = (d) => (STATIC ? "" : ` style="animation-delay:${d}s"`);

function session() {
  const handle = (C.name || C.user || "me").split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9_-]/g, "") || C.user;
  const P = `${handle}@${C.alias || "github"}`;
  const cx = f(20 + ([...P].length + 5) * 7.8 + 3); // 13px mono ≈ 7.8px/char; "<P> ~ % "
  const prompt = (y) => `<text x="20" y="${y}" xml:space="preserve"><tspan fill="${K.ac}">${esc(P)}</tspan><tspan fill="${K.mu}"> ~ %</tspan></text>`;
  // Cover rect slides right in steps → typewriter reveal of the command.
  const cmd = (y, s, dur, delay) => {
    const w = Math.ceil(s.length * 7.8) + 8;
    return `<text x="${cx}" y="${y}" fill="${K.tx}">${esc(s)}</text>${STATIC ? "" : `
<rect x="${f(cx - 2)}" y="${y - 14}" width="${w}" height="20" fill="${K.win}" class="t" style="--n:${s.length};animation-duration:${dur}s;animation-delay:${delay}s;transform:translateX(${w}px)"/>`}`;
  };
  const projects = featured.map((r) => `${r}/`).join("    ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="846" height="252" viewBox="0 0 846 252" data-theme="${theme}" role="img" aria-label="${esc(`Terminal: whoami ${C.name}, ${C.tagline || ""}`)}">
<style>
text{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}${STATIC ? "" : `
.f{animation:fade .25s ease-out both}
.t{animation:type steps(var(--n)) both}
.k{animation:blink 1.1s steps(1) 3.6s infinite}
@keyframes fade{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}
@keyframes type{from{transform:translateX(0)}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`}
</style>
<rect x="0.5" y="0.5" width="845" height="251" rx="6" fill="${K.win}" stroke="${K.bd}"/>
${K.bar !== K.win ? `<path d="M1 32V6.5A5.5 5.5 0 0 1 6.5 1H839.5A5.5 5.5 0 0 1 845 6.5V32Z" fill="${K.bar}"/>\n` : ""}<path d="M1 32.5H845" stroke="${K.bd}"/>
${K.dots.map((c, i) => `<circle cx="${20 + i * 17}" cy="16" r="5" fill="${c}"/>`).join("")}
<text x="423" y="20" font-size="12" fill="${K.mu}" text-anchor="middle">${esc(P)} — zsh</text>
<text x="826" y="20" font-size="12" fill="${K.mu}" text-anchor="end">${esc(trunc(C.location, 40))}</text>
<g font-size="13">
${prompt(62)}
${cmd(62, "whoami", 0.45, 0.4)}
<g class="f"${dl(1)}><text x="18" y="104" font-size="36" font-weight="700" letter-spacing="-1" fill="${K.hi}">${esc(trunc(C.name, 28))}</text>
${stack.length ? `<text x="826" y="104" font-size="12" fill="${K.mu}" text-anchor="end"># ${esc(stack.join(" · "))}</text>` : ""}</g>
<g class="f"${dl(1.3)}>${prompt(136)}</g>
${cmd(136, "cat role.txt", 0.7, 1.45)}
<text class="f"${dl(2.3)} x="20" y="158" fill="${K.tx}">${esc(trunc(C.tagline, 100))}</text>
<g class="f"${dl(2.6)}>${prompt(190)}</g>
${cmd(190, "ls ~/projects", 0.75, 2.75)}
<text class="f"${dl(3.6)} x="20" y="212" fill="${K.ac}" xml:space="preserve">${esc(trunc(projects, 100))}</text>
<g class="f"${dl(3.8)}>${prompt(236)}
<rect class="k" x="${cx}" y="225" width="8" height="15" fill="${K.cur}"/></g>
</g>
</svg>
`;
}

function masthead() {
  const kicker = `${C.alias || C.user || ""}${C.location ? ` / ${C.location}` : ""}`.toUpperCase();
  const x1 = Math.max(170, Math.ceil(48 + [...kicker].length * 8.6 + 16)), x2 = 790, len = x2 - x1;
  // Highlight the first two featured project names inside the tagline.
  const names = featured.slice(0, 2).filter(Boolean);
  let tag = esc(trunc(C.tagline, 90));
  if (names.length) {
    const re = new RegExp(`(${names.map((n) => esc(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    tag = tag.replace(re, `<tspan fill="${K.tx}">$1</tspan>`);
  }
  const rise = (d) => (STATIC ? "" : `style="animation-delay:${d}s"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="846" height="220" viewBox="0 0 846 220" data-theme="${theme}" role="img" aria-label="${esc(`${C.name} — ${C.tagline || ""}`)}">
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
.m{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}${STATIC ? "" : `
.r{animation:rise .5s cubic-bezier(.2,.7,.2,1) both}
.h{stroke-dasharray:${len};animation:draw .8s ease-out .1s both}
.q{transform-box:fill-box;transform-origin:center;animation:pulse .6s ease-in-out .9s both}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes draw{from{stroke-dashoffset:${len}}to{stroke-dashoffset:0}}
@keyframes pulse{0%{opacity:0}1%{opacity:1;transform:none}50%{transform:scale(1.8)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`}
</style>
<rect width="846" height="220" rx="6" fill="${K.page}"/>
<text class="m r" ${rise(0)} x="48" y="60" font-size="11" letter-spacing="2" fill="${K.mu}">${esc(kicker)}</text>
<path class="h" d="M${x1} 56.5H${x2}" stroke="${K.ac}" stroke-width="1"/>
<rect class="q" x="${x2}" y="53.5" width="6" height="6" fill="${K.ac}"/>
<text class="r" ${rise(0.15)} x="48" y="128" font-size="56" font-weight="800" letter-spacing="-2" fill="${K.tx}">${esc(trunc(C.name, 24))}</text>
<text class="r" ${rise(0.3)} x="48" y="164" font-size="17" fill="${K.sub}">${tag}</text>
${stack.map((s, i) => `<text class="m r" ${rise(0.45 + i * 0.08)} x="798" y="${104 + i * 18}" font-size="12" text-anchor="end" fill="${K.mu}">${esc(trunc(s, 24))}</text>`).join("\n")}
</svg>
`;
}

// --compact helpers: greedy word wrap with "…" on the last allowed line.
function wrap(s, cols, max) {
  const out = [""];
  for (const w of String(s || "").split(/\s+/).filter(Boolean)) {
    const cur = out.at(-1), next = cur ? `${cur} ${w}` : w;
    if ([...next].length <= cols) out[out.length - 1] = next;
    else if (!cur) out[out.length - 1] = [...w].slice(0, cols).join("");
    else out.push(w);
  }
  if (out.length <= max) return out.filter(Boolean);
  const last = [...out[max - 1]];
  return [...out.slice(0, max - 1), (last.length >= cols ? last.slice(0, cols - 1) : last).join("").replace(/[\s·—,]+$/, "") + "…"];
}

function sessionCompact() {
  const handle = (C.name || C.user || "me").split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9_-]/g, "") || C.user;
  const P = `${handle}@${C.alias || "github"}`, CW = 7.22, W = 300;
  const cx = f(16 + ([...P].length + 5) * CW + 2);
  const prompt = (y) => `<text x="16" y="${y}" xml:space="preserve"><tspan fill="${K.ac}">${esc(P)}</tspan><tspan fill="${K.mu}"> ~ %</tspan></text>`;
  const cmd = (y, s, dur, delay) => {
    const w = Math.ceil(s.length * CW) + 8;
    return `<text x="${cx}" y="${y}" fill="${K.tx}">${esc(s)}</text>${STATIC ? "" : `
<rect x="${f(cx - 2)}" y="${y - 12}" width="${w}" height="16" fill="${K.win}" class="t" style="--n:${s.length};animation-duration:${dur}s;animation-delay:${delay}s;transform:translateX(${w}px)"/>`}`;
  };
  const tag = wrap(C.tagline, Math.floor((W - 32) / CW), 3);
  const yT = 116, yL = yT + 20 + (tag.length - 1) * 17 + 28, yE = yL + 20 + Math.max(0, featured.length - 1) * 17 + 26, H = yE + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-theme="${theme}" data-variant="session" data-compact="true" role="img" aria-label="${esc(`Terminal: whoami ${C.name}, ${C.tagline || ""}`)}">
<style>
text{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}${STATIC ? "" : `
.f{animation:fade .25s cubic-bezier(.2,.7,.2,1) both}
.t{animation:type steps(var(--n)) both}
.k{animation:blink 1.1s steps(1) 3s infinite}
@keyframes fade{from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}
@keyframes type{from{transform:translateX(0)}}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`}
</style>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="6" fill="${K.win}" stroke="${K.bd}"/>
${K.bar !== K.win ? `<path d="M1 32V6.5A5.5 5.5 0 0 1 6.5 1H${W - 6.5}A5.5 5.5 0 0 1 ${W - 1} 6.5V32Z" fill="${K.bar}"/>\n` : ""}<path d="M1 32.5H${W - 1}" stroke="${K.bd}"/>
${K.dots.map((c, i) => `<circle cx="${20 + i * 17}" cy="16" r="5" fill="${c}"/>`).join("")}
<text x="${W / 2 + 20}" y="20" font-size="11" fill="${K.mu}" text-anchor="middle">${esc(P)} — zsh</text>
<clipPath id="w"><rect x="1" y="33" width="${W - 2}" height="${H - 34}"/></clipPath>
<g font-size="12" clip-path="url(#w)">
${prompt(58)}
${cmd(58, "whoami", 0.3, 0.3)}
<text class="f"${dl(0.7)} x="15" y="90" font-size="24" font-weight="700" letter-spacing="-.5" fill="${K.hi}">${esc(trunc(C.name, 18))}</text>
<g class="f"${dl(0.9)}>${prompt(yT)}</g>
${cmd(yT, "cat role.txt", 0.45, 1)}
${tag.map((l, i) => `<text class="f"${dl(f(1.5 + i * 0.08))} x="16" y="${yT + 20 + i * 17}" fill="${K.tx}">${esc(l)}</text>`).join("\n")}
<g class="f"${dl(1.8)}>${prompt(yL)}</g>
${cmd(yL, "ls ~/projects", 0.45, 1.9)}
${featured.map((r, i) => `<text class="f"${dl(f(2.4 + i * 0.1))} x="16" y="${yL + 20 + i * 17}" fill="${K.ac}">${esc(trunc(`${r}/`, 36))}</text>`).join("\n")}
<g class="f"${dl(2.75)}>${prompt(yE)}
<rect class="k" x="${cx}" y="${yE - 10}" width="7" height="13" fill="${K.cur}"/></g>
</g>
</svg>
`;
}

function mastheadCompact() {
  const W = 300, kicker = `${C.alias || C.user || ""}${C.location ? ` / ${C.location}` : ""}`.toUpperCase();
  const x1 = Math.ceil(16 + [...kicker].length * 7.52 + 10), x2 = W - 22, len = Math.max(0, x2 - x1);
  const names = featured.slice(0, 2).filter(Boolean);
  const re = names.length && new RegExp(`(${names.map((n) => esc(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const tag = wrap(C.tagline, 38, 3).map((l) => (re ? esc(l).replace(re, `<tspan fill="${K.tx}">$1</tspan>`) : esc(l)));
  const yS = 102 + (tag.length - 1) * 19 + 30, H = yS + Math.max(0, stack.length - 1) * 16 + 22;
  const rise = (d) => (STATIC ? "" : `style="animation-delay:${d}s"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-theme="${theme}" data-variant="masthead" data-compact="true" role="img" aria-label="${esc(`${C.name} — ${C.tagline || ""}`)}">
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
.m{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}${STATIC ? "" : `
.r{animation:rise .5s cubic-bezier(.2,.7,.2,1) both}
.h{stroke-dasharray:${len};animation:draw .8s ease-out .1s both}
.q{transform-box:fill-box;transform-origin:center;animation:pulse .6s ease-in-out .9s both}
@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes draw{from{stroke-dashoffset:${len}}to{stroke-dashoffset:0}}
@keyframes pulse{0%{opacity:0}1%{opacity:1;transform:none}50%{transform:scale(1.8)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`}
</style>
<rect width="${W}" height="${H}" rx="6" fill="${K.page}"/>
<text class="m r" ${rise(0)} x="16" y="34" font-size="10" letter-spacing="1.5" fill="${K.mu}">${esc(trunc(kicker, 30))}</text>
${len >= 24 ? `<path class="h" d="M${x1} 30.5H${x2}" stroke="${K.ac}" stroke-width="1"/>
<rect class="q" x="${x2}" y="27.5" width="6" height="6" fill="${K.ac}"/>` : ""}
<text class="r" ${rise(0.15)} x="15" y="72" font-size="26" font-weight="800" letter-spacing="-.5" fill="${K.tx}">${esc(trunc(C.name, 20))}</text>
${tag.map((l, i) => `<text class="r" ${rise(f(0.3 + i * 0.06))} x="16" y="${102 + i * 19}" font-size="13" fill="${K.sub}">${l}</text>`).join("\n")}
${stack.map((s, i) => `<text class="m r" ${rise(f(0.5 + i * 0.08))} x="16" y="${yS + i * 16}" font-size="11" fill="${K.mu}" xml:space="preserve">${i ? "  " : "# "}${esc(trunc(s, 36))}</text>`).join("\n")}
</svg>
`;
}

if (!["session", "masthead"].includes(tpl)) throw new Error("--template session|masthead");
write(OUT, SM ? (tpl === "session" ? sessionCompact() : mastheadCompact()) : tpl === "session" ? session() : masthead());
