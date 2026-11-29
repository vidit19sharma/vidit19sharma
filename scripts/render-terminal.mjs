#!/usr/bin/env node
// Render the "open the live terminal" CTA card (846 wide) that sits under the monthly card.
import { args, esc, readJSON, write, palette, titlebar, MONO } from "./_lib.mjs";

const a = args(`
Usage: node render-terminal.mjs --config profile.config.json [--data data/github.json] [--variant split|marquee|cta] [--compact] [--theme dark|light|light-warm|light-cool] [--static] [--out assets/terminal[-light].svg]
split (default): replay of help + a 20-week contribution strip (needs --data) beside the CTA. marquee: one quiet row of commands lighting up in turn.
cta: 470x270 CTA-only tile that sits beside neofetch (heatmap off); --compact = 300-wide version for the mobile stack.
Reads links.terminal (required), user, handle_prompt. --static: settled end state, no animation.`, ["config"]);
const theme = a.theme || "dark", STATIC = !!a.static, V = a.variant || "split", SM = V === "cta" && !!a.compact;
if (!["split", "marquee", "cta"].includes(V)) throw new Error(`--variant split|marquee|cta (got ${V})`);
const K = palette(theme), C = readJSON(a.config);
if (!C.links?.terminal) throw new Error("config links.terminal is empty; build the Pages terminal first");
const HOST = C.links.terminal.replace(/^https?:\/\//, "").replace(/\/+$/, "");
const P = `${C.handle_prompt || `${C.user}@github`}:~$ `;
const OUT = typeof a.out === "string" ? a.out : `assets/terminal${theme === "dark" ? "" : "-light"}.svg`;
const f = (x) => +x.toFixed(2);
// Mirrors templates/site.template.html CMDS (same one-line descriptions as the site's `help`).
const CMDS = [["help", "list commands"], ["whoami", "who is this"], ["projects", "featured repos · open <name>"],
  ["contributions", "last-year heatmap"], ["mascot", "ascii portrait"], ["matrix", "toggle glyph rain"]];
const W = V !== "cta" ? 846 : SM ? 300 : 470, BAR = K.frame ? 22 : 0;
const dl = (s) => (STATIC ? "" : ` style="animation-delay:${f(s)}s"`);
// Typewriter: a card-coloured cover slides right in steps (same trick as render-hero).
const type = (x, y, s, cw, dur, delay) => {
  if (STATIC) return "";
  const w = Math.ceil(s.length * cw) + 8;
  return `<rect class="t" x="${f(x - 2)}" y="${y - 12}" width="${w}" height="16" fill="${K.card}" style="--n:${s.length};animation-duration:${dur}s;animation-delay:${delay}s;transform:translateX(${w}px)"/>`;
};
const pill = (x, y, s, cw, h, hot) => {
  const w = f(s.length * cw + 16);
  return { w, svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" ${hot ? `fill="${K.ac}"` : `fill="none" stroke="${K.border}"`}/><text x="${f(x + w / 2)}" y="${y + h / 2 + 4}" text-anchor="middle" fill="${hot ? K.card : K.ac}">${s}</text>` };
};

let H, body, css = "";
if (V === "split") {
  if (typeof a.data !== "string") throw new Error("--variant split needs --data data/github.json");
  const D = readJSON(a.data), n = D.counts.length, CW = 7.22; // 12px mono
  H = 220;
  // Last 20 calendar weeks (columns start on Sunday, as in render-heatmap).
  const lastCol = Math.floor((n - 1) / 7), c0 = lastCol - 19;
  let cells = "", sum = 0;
  for (let c = 0; c < 20; c++) {
    let col = "";
    for (let r = 0; r < 7; r++) {
      const k = (c0 + c) * 7 + r;
      if (k < 0) continue;
      const l = k < n ? +D.levels[k] || 0 : 0;
      if (k < n) sum += +D.counts[k] || 0;
      col += `<use href="#q" y="${r * 8}" class="l${l}"/>`;
    }
    cells += `<g class="f" transform="translate(${16 + c * 8} 140)"${dl(2.85 + c * 0.03)}>${col}</g>`;
  }
  const px = f(16 + [...P].length * CW);
  const prompt = (y, cmd, d) => `<text x="16" y="${y}" xml:space="preserve"${d === undefined ? "" : ` class="f"${dl(d)}`}><tspan fill="${K.ac}">${esc(P)}</tspan><tspan fill="${K.text}">${cmd}</tspan></text>`;
  const rows = CMDS.filter(([c]) => ["whoami", "projects", "contributions", "mascot"].includes(c))
    .map(([c, d], i) => `<text class="f" x="16" y="${52 + i * 17}" xml:space="preserve"${dl(0.9 + i * 0.18)}><tspan fill="${K.ac}">${c.padEnd(14)}</tspan><tspan fill="${K.muted}">${esc(d)}</tspan></text>`).join("");
  let px2 = 504, py = 128, pills = "";
  CMDS.forEach(([c], i) => {
    if (i === 4) (px2 = 504), (py = 154);
    const p = pill(px2, py, c, 6.62, 20, false); pills += p.svg; px2 = f(px2 + p.w + 6);
  });
  const ccx = f(px + "contributions".length * CW + 2);
  body = `<defs><rect id="q" width="7" height="7" rx="1.5"/></defs>
<g font-family="${MONO}" font-size="12">
${prompt(30, "help")}${type(px, 30, "help", CW, 0.4, 0.2)}
${rows}
${prompt(128, "contributions", 1.6)}${type(px, 128, "contributions", CW, 0.9, 1.9)}
<rect class="f" x="${ccx}" y="118" width="7" height="13" fill="${K.cursor}"${dl(2.8)}/>
<g stroke="${K.border}" stroke-width=".8" stroke-opacity=".5">${cells}</g>
<text class="f" x="190" y="172" font-size="11" fill="${K.muted}"${dl(3.5)}>${sum} contributions in the last 20 weeks</text>
</g>
<path d="M480.5 20V200" stroke="${K.border}"/>
<g font-family="${MONO}">
<circle class="p" cx="508" cy="40.5" r="3" fill="${K.ac}"/>
<text x="518" y="44" font-size="10" letter-spacing="1" fill="${K.muted}">LIVE · ${esc(HOST)}</text>
<text x="503" y="84" font-size="26" font-weight="700" fill="${K.text}">Open the terminal →</text>
<text x="504" y="110" font-size="11" fill="${K.muted}">Type help. Projects, graph, mascot, real data.</text>
<g font-size="11">${pills}</g>
<text x="504" y="200" font-size="10" fill="${K.muted}">↑↓ history · Tab complete · Esc</text>
</g>`;
  if (!STATIC) css = `<style>.f{animation:fade .3s ease-out both}.t{animation:type steps(var(--n)) both}.p{animation:pulse 2s ease-in-out infinite}
@keyframes fade{from{opacity:0}}@keyframes type{from{transform:translateX(0)}}@keyframes pulse{50%{fill:${K.ac2};opacity:.45}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>\n`;
  css += `<style>${K.heat.map((h, i) => `.l${i}{fill:${h}}`).join("")}.l1,.l2,.l3,.l4{stroke:none}</style>\n`;
} else if (V === "cta") {
  // Sibling of neofetch (same 16px gutter, 12px mono, prompt markup); entrance once, then only the dot + cursor move.
  const R = W - 16, NP = C.handle_prompt || `${C.user}@github`, CW = 7.22;
  const e = (d, s) => (STATIC ? s : s.replace(/^<(\w+)/, `<$1 class="e"${dl(d)}`));
  const VALUE = "Type help. Projects, graph, mascot, real data.";
  const vl = [""];
  for (const w of VALUE.split(" ")) (vl.at(-1) + " " + w).trim().length * CW > R - 16 ? vl.push(w) : (vl[vl.length - 1] = (vl.at(-1) + " " + w).trim());
  let y = SM ? 58 : 100;
  const head = e(0.15, `<text x="16" y="${y}" font-size="${SM ? 22 : 28}" font-weight="700" fill="${K.text}">Open the terminal →</text>`);
  y += SM ? 22 : 28;
  const value = vl.map((l, i) => e(0.3, `<text x="16" y="${y + i * 17}" font-size="12" fill="${K.muted}">${l}</text>`)).join("");
  y += (vl.length - 1) * 17 + (SM ? 16 : 18);
  let px = 16, pills = "";
  CMDS.forEach(([c], i) => {
    const w = c.length * 6.62 + 16;
    if (px + w > R) (px = 16), (y += 28);
    pills += e(0.45 + i * 0.06, `<g>${pill(px, y, c, 6.62, 22, false).svg}</g>`); px = f(px + w + 8);
  });
  y += 22;
  const hints = `<text x="${SM ? 16 : R}" y="${SM ? y + 26 : 0}" font-size="10" fill="${K.muted}"${SM ? "" : ' text-anchor="end"'}>↑↓ history · Tab complete · Esc</text>`;
  const dy = (SM ? y + 42 : 222) + 0.5, py = dy + 27.5;
  H = py + 20;
  body = `<g font-family="${MONO}">
${e(0, `<g><circle class="p" cx="19" cy="20.5" r="3" fill="${K.ac}"/><text x="30" y="24" font-size="11" letter-spacing="1" fill="${K.muted}">LIVE · <tspan fill="${K.text}">${esc(HOST)}</tspan></text></g>`)}
${head}
${value}
<g font-size="11">${pills}</g>
${SM ? e(1, hints) : ""}
${e(0.9, `<g><path d="M16 ${dy}H${R}" stroke="${K.border}"/><text x="16" y="${py}" font-size="12" xml:space="preserve"><tspan fill="${K.ac}">${esc(NP)}</tspan><tspan fill="${K.muted}"> ~ % </tspan></text>${SM ? "" : hints.replace('y="0"', `y="${py}"`)}</g>`)}
<rect class="c" x="${f(16 + ([...NP].length + 5) * CW)}" y="${py - 10}" width="7" height="13" fill="${K.cursor}"/>
</g>`;
  if (!STATIC) css = `<style>.e{animation:rise .4s cubic-bezier(.2,.7,.2,1) both}.p{animation:pulse 2s ease-in-out infinite}.c{animation:blink 1.1s steps(1,end) 1.4s infinite}
@keyframes rise{from{opacity:0;transform:translateY(6px)}}@keyframes pulse{50%{fill:${K.ac2};opacity:.45}}@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>\n`;
} else {
  H = 120;
  const PY = 34, PH = 22, CW = 6.62;
  let x = 160, pills = "", hot = "", ghost = "";
  CMDS.forEach(([c, d], i) => {
    const off = pill(x, PY, c, CW, PH, false), on = pill(x, PY, c, CW, PH, true);
    pills += off.svg;
    const base = i === 0 ? "" : ' opacity="0"';
    hot += STATIC ? (i === 0 ? on.svg : "") : `<g class="h"${base}${dl(i * 1.2)}>${on.svg}</g>`;
    ghost += STATIC ? (i === 0 ? `<text x="160" y="82">› ${esc(d)}</text>` : "") : `<text class="h" x="160" y="82"${base}${dl(i * 1.2)}>› ${esc(d)}</text>`;
    x = f(x + off.w + 8);
  });
  body = `<g font-family="${MONO}">
<text x="20" y="50" font-size="13" font-weight="700" fill="${K.ac}">$ try it live →</text>
<g font-size="11">${pills}${hot}</g>
<g font-size="11" fill="${K.muted}">${ghost}</g>
<text x="806" y="50" font-size="13" font-weight="700" fill="${K.text}" text-anchor="end">${esc(HOST)}</text>
<text class="n" x="812" y="50" font-size="13" font-weight="700" fill="${K.ac}">→</text>
</g>`;
  if (!STATIC) css = `<style>.h{animation:on 7.2s steps(1,end) infinite}.n{animation:nudge 1.2s ease-in-out infinite}
@keyframes on{0%{opacity:1}16.66%{opacity:0}100%{opacity:0}}@keyframes nudge{50%{transform:translateX(4px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>\n`;
}

H += BAR;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-theme="${theme}" data-variant="${V}"${SM ? ' data-compact="true"' : ""} role="img" aria-label="Open the interactive terminal">
<title>Open the interactive terminal</title>
${css}${BAR ? `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="6" fill="${K.card}" stroke="${K.border}"/>
${titlebar(K, W, BAR, SM ? "interactive terminal" : `${HOST} · interactive terminal`)}
<g transform="translate(0 ${BAR})">` : `<rect width="${W}" height="${H}" rx="6" fill="${K.card}"/>`}
${body}
${BAR ? "</g>" : ""}</svg>
`;
write(OUT, svg);
