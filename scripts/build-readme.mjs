#!/usr/bin/env node
// Fill templates/README.template.md from config + contributions + audit → README.md (HTML-only, <h3> only, no inline style).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { args, esc, render, readJSON, write, activityBlock, warnMissing, TEMPLATES } from "./_lib.mjs";
import { aboutBullets } from "./_about.mjs";

const a = args(`
Usage: node build-readme.mjs --config profile.config.json [--data data/github.json] [--audit data/audit.json] [--out README.md]
Sections are toggled by config.sections. Asset paths are relative to the README (assets/...).`, ["config"]);
const OUT = typeof a.out === "string" ? a.out : "README.md";
const C = readJSON(a.config);
const D = typeof a.data === "string" ? readJSON(a.data) : null;
const A = typeof a.audit === "string" ? readJSON(a.audit) : null;
const L = C.links || {};
const term = L.terminal && (/^https?:/.test(L.terminal) ? L.terminal : `https://${L.terminal}`).replace(/\/+$/, "");
const S = { hero: "session", socials: true, ascii: true, neofetch: true, heatmap: "square", monthly: true, terminal: !!term, projects: true, stack: true, stats: "none", snake: false, activity: true, footer: true, ...C.sections };
const U = C.user, both = C.theme === "both", outDir = dirname(resolve(OUT));
const repo = (n) => A?.repos?.find((r) => r.name.toLowerCase() === n.toLowerCase()) || {};

// theme both → <picture> with prefers-color-scheme sources; dark|light → single <img> for that theme.
const pic = (dark, light, attrs) => both
  ? `<picture><source media="(prefers-color-scheme: dark)" srcset="${esc(dark)}"><source media="(prefers-color-scheme: light)" srcset="${esc(light)}"><img src="${esc(dark)}" ${attrs}></picture>`
  : `<img src="${esc(C.theme === "light" ? light : dark)}" ${attrs}>`;
const asset = (n, attrs) => pic(`assets/${n}.svg`, `assets/${n}-light.svg`, attrs);
const has = (f) => existsSync(join(outDir, f));
// Mobile swap (< 600px) to a 300-wide twin. Compound sources stay UNSPACED "(prefers-color-scheme:dark)": GitHub's
// <themed-picture> rewrites the spaced form for forced-theme users and drops the "and (max-width…)" half.
const MQ = "(max-width: 600px)";
const narrow = (sm, smL, w = "") => both
  ? `<source media="(prefers-color-scheme:dark) and ${MQ}" srcset="${esc(sm)}"${w}><source media="(prefers-color-scheme:light) and ${MQ}" srcset="${esc(smL)}"${w}>`
  : `<source media="${MQ}" srcset="${esc(C.theme === "light" ? smL : sm)}"${w}>`;
// hero / activity: <name>-sm{,-light}.svg present → mobile sources first; otherwise asset() byte-identical.
const mAsset = (n, attrs) => {
  const sm = `assets/${n}-sm.svg`, smL = `assets/${n}-sm-light.svg`;
  if (!(both ? has(sm) && has(smL) : has(C.theme === "light" ? smL : sm))) return asset(n, attrs);
  const p = asset(n, attrs);
  return p.startsWith("<picture>") ? p.replace("<picture>", `<picture>${narrow(sm, smL)}`) : `<picture>${narrow(sm, smL)}${p}</picture>`;
};

// Socials (skillicons, same look as the mock).
const socials = [
  [L.website || C.site, "vercel", "Website"], [L.linkedin, "linkedin", "LinkedIn"], [L.x, "twitter", "X"],
  [L.email && (L.email.startsWith("mailto:") ? L.email : `mailto:${L.email}`), "gmail", "Email"],
].filter(([u]) => u).map(([u, i, alt]) => `<a href="${esc(/^(https?:|mailto:)/.test(u) ? u : `https://${u}`)}"><img src="https://skillicons.dev/icons?i=${i}" width="36" alt="${alt}"></a>`).join("&nbsp;\n");

// About bullets: config.about[] (plain text, escaped) or derived from projects/audit/stack.
// The hero already prints the tagline, so the positioning line only appears here when the hero is off.
const feat = (C.projects || []).slice(0, 3);
const desc = (p) => p.description || repo(p.repo).description || "";
const siteHref = C.site && (/^https?:/.test(C.site) ? C.site : `https://${C.site}`);
const heroOn = !!S.hero && S.hero !== "none";
const AU = A?.user || A?.profile || {};
const langCount = {};
for (const r of A?.repos || []) if (r.language) langCount[r.language] = (langCount[r.language] || 0) + 1;
const langs = (D?.languages?.length ? D.languages.map((l) => l.name) : Object.keys(langCount).sort((x, y) => langCount[y] - langCount[x])).slice(0, 3);
const since = AU.created_at && ` since ${String(AU.created_at).slice(0, 4)}`;
const dataLine = (AU.public_repos != null || langs.length) && `📦 ${[AU.public_repos != null && `${AU.public_repos} public repos${since || ""}`, langs.length && esc(langs.join(", "))].filter(Boolean).join(" · ")}`;
const about = C.about?.length ? C.about.map(esc) : [
  !heroOn && (C.tagline || C.bio) && `🌱 ${esc(C.tagline || C.bio)}`,
  feat[0] && `🔭 Building <b>${esc(feat[0].repo)}</b>${desc(feat[0]) ? ` — ${esc(desc(feat[0]))}` : ""}`,
  feat.length > 1 && `🧩 Also shipping ${feat.slice(1).map((p) => `<b>${esc(p.repo)}</b>`).join(" and ")}`,
  dataLine,
  C.stack?.length && `💬 Ask me about ${esc(C.stack.slice(0, 3).join(", "))}`,
  (C.location || siteHref) && `📍 ${[C.location && esc(C.location), siteHref && `<a href="${esc(siteHref)}">${esc(C.site.replace(/^https?:\/\//, ""))}</a>`].filter(Boolean).join(" · ")}`,
].filter(Boolean);
if (term) about.push(`⌨️ Try the interactive terminal → <a href="${esc(term)}">${esc(term.replace(/^https?:\/\//, ""))}</a>`);

// [ascii][about.md tile] composite (render-about.mjs + compose-row.mjs) replaces the ascii + bullets table: tables never stack.
const aboutTile = S.about_tile ?? has("assets/about.svg");
const AR = (n) => `assets/row-about${n}.svg`;
const aboutRowOn = aboutTile && S.ascii && has(AR(""));
if (aboutTile && S.ascii && !aboutRowOn) console.warn(`about_tile: ${AR("")} missing; keeping the ascii + bullets table (compose it with compose-row.mjs)`);
const aboutAlt = `width="846" alt="${esc(`ASCII portrait of ${C.name} · about: ${aboutBullets({ config: C, audit: A, data: D }).map((b) => b.text).join("; ")}`)}"`;
const about_row_html = both
  ? `<picture><source media="(prefers-color-scheme:dark) and ${MQ}" srcset="${AR("-stack")}"><source media="${MQ}" srcset="${AR("-stack-light")}"><source media="(prefers-color-scheme: dark)" srcset="${AR("")}"><img src="${AR("-light")}" ${aboutAlt}></picture>`
  : ((l) => `<picture><source media="${MQ}" srcset="${AR(`-stack${l}`)}"><img src="${AR(l)}" ${aboutAlt}></picture>`)(C.theme === "light" ? "-light" : "");

// Heatmap.
const hstyle = S.heatmap === "glyph" ? "heatmap-glyph" : "heatmap";
const heatAlt = D ? `${D.total} contributions in the last year` : "Contributions";
const heatmap_html = pic(`assets/${hstyle}-dark.svg`, `assets/${hstyle}-light.svg`, `width="470" alt="${esc(heatAlt)}"`);
const neofetch_html = asset("neofetch", `width="300" alt="neofetch: ${esc(C.name)}"`);
const heatOn = S.heatmap && S.heatmap !== "none";
// terminal_variant cta = CTA tile in the heatmap's slot beside neofetch; with the heatmap on it falls back to the full-width card.
const ctaWant = S.terminal && term && C.terminal_variant === "cta";
if (ctaWant && heatOn) console.warn("terminal_variant cta needs sections.heatmap:false; placing the terminal card full-width (render it with --variant split)");
const ctaOn = ctaWant && !heatOn;
const termAlt = term && `Open the interactive terminal at ${esc(term.replace(/^https?:\/\//, ""))}`;
const termA = (h) => `<a href="${esc(term)}" title="Open the interactive terminal">${h}</a>`;

// [neofetch][heatmap|terminal cta] row. mobile_stack + compose-row.mjs output → one <picture> that swaps to the stacked
// composite under 600px. "(prefers-color-scheme:dark)" has NO space on purpose: GitHub's <themed-picture> rewrites
// "(prefers-color-scheme: dark)" sources for forced-theme users and drops the "and (max-width…)" half.
const R = (n) => `assets/row-stats${n}.svg`;
const stackOn = S.mobile_stack !== false && S.neofetch && (heatOn || ctaOn) && existsSync(join(outDir, R("")));
// One link per image on GitHub: with cta the whole composite (neofetch half too) opens the terminal.
const stackAttrs = `width="846" alt="${ctaOn ? "neofetch card and link to the interactive terminal" : esc(`neofetch: ${C.name} · ${heatAlt}`)}"`;
const rowPic = `<picture>${both
  ? `<source media="(prefers-color-scheme:dark) and (max-width: 600px)" srcset="${R("-stack")}"><source media="(prefers-color-scheme:light) and (max-width: 600px)" srcset="${R("-stack-light")}"><source media="(prefers-color-scheme: dark)" srcset="${R("")}"><source media="(prefers-color-scheme: light)" srcset="${R("-light")}"><img src="${R("")}" ${stackAttrs}>`
  : ((l) => `<source media="(max-width: 600px)" srcset="${R(`-stack${l}`)}"><img src="${R(l)}" ${stackAttrs}>`)(C.theme === "light" ? "-light" : "")}</picture>`;
const cards_html = stackOn
  ? `<p align="center">${ctaOn ? termA(rowPic) : rowPic}</p>`
  : `<table><tr>\n${[S.neofetch && `<td${ctaOn ? ' width="300"' : ""} valign="top">${neofetch_html}</td>`, heatOn && `<td valign="top">${heatmap_html}</td>`,
    ctaOn && `<td width="470" valign="top">${termA(asset("terminal", `width="470" alt="${termAlt}"`))}</td>`].filter(Boolean).map((h) => `${h}\n`).join("")}</tr></table>`;

// Projects: 2-col table.
// Thumbs get a dark/light <picture>: SVG always (render-shots.mjs --theme); PNG only when <repo>-light.png exists (single-theme demos stay one <img>).
const shot = (f) => existsSync(join(outDir, "assets/shots", f));
const thumb = (p, attrs) => !shot(`${p.repo}.png`) ? pic(`assets/shots/${p.repo}.svg`, `assets/shots/${p.repo}-light.svg`, attrs)
  : shot(`${p.repo}-light.png`) ? pic(`assets/shots/${p.repo}.png`, `assets/shots/${p.repo}-light.png`, attrs) : `<img src="${esc(`assets/shots/${p.repo}.png`)}" ${attrs}>`;
const cell = (p) => {
  const src = `https://github.com/${p.owner || U}/${p.repo}`, href = p.demo || src;
  const stars = repo(p.repo).stargazers_count ?? 0;
  return `<td width="50%" valign="top">
<a href="${esc(href)}">${thumb(p, `width="400" alt="${esc(p.repo)}"`)}</a><br>
<b><a href="${esc(src)}">${esc(p.repo)}</a></b> &nbsp;⭐ ${stars}<br>
${desc(p) ? `${esc(desc(p))}<br>\n` : ""}${(p.tags || []).map((t) => `<code>${esc(t)}</code>`).join(" ")}${p.tags?.length ? "<br>\n" : ""}${p.demo ? `<a href="${esc(p.demo)}">Live demo</a> · ` : ""}<a href="${esc(src)}">Source</a>
</td>`;
};
const P = C.projects || [], rows = [];
for (let i = 0; i < P.length; i += 2) rows.push(`<tr>\n${P.slice(i, i + 2).map(cell).join("\n")}\n</tr>`);

// Project cards (render-cards.mjs): one linked <picture> per project, NO whitespace between anchors, so two 423-wide
// cards share the 846 column and wrap to one per line on phones (300-wide -sm twins). Any card missing → table.
const cardFiles = (r) => [`assets/cards/${r}.svg`, `assets/cards/${r}-light.svg`, `assets/cards/${r}-sm.svg`, `assets/cards/${r}-sm-light.svg`]
  .filter((_, i) => both || (C.theme === "light" ? i % 2 : !(i % 2)));
const cardsReady = P.length > 0 && P.every((p) => cardFiles(p.repo).every(has));
const cardsOn = (S.project_cards ?? cardsReady) && cardsReady;
if (S.project_cards && !cardsReady) console.warn("project_cards: some assets/cards/<repo>[-sm][-light].svg missing; keeping the projects table (run render-cards.mjs)");
const card = (p) => {
  const src = `https://github.com/${p.owner || U}/${p.repo}`, demo = C.card_link === "demo" && p.demo;
  const f = (s) => `assets/cards/${p.repo}${s}.svg`;
  const img = `width="423" alt="${esc(`${p.repo}${desc(p) ? ` — ${desc(p)}` : ""}`)}"`;
  const body = both
    ? `${narrow(f("-sm"), f("-sm-light"), ' width="300"')}<source media="(prefers-color-scheme: dark)" srcset="${esc(f(""))}"><source media="(prefers-color-scheme: light)" srcset="${esc(f("-light"))}"><img src="${esc(f("-light"))}" ${img}>`
    : `${narrow(f("-sm"), f("-sm-light"), ' width="300"')}<img src="${esc(f(C.theme === "light" ? "-light" : ""))}" ${img}>`;
  return `<a href="${esc(demo || src)}" title="${esc(demo ? `${p.repo} — live demo` : p.repo)}"><picture>${body}</picture></a>`;
};
const projects_html = cardsOn ? `<p>${P.map(card).join("")}</p>` : `<table>\n${rows.join("\n")}\n</table>`;

// Stack → skillicons ids.
const ICON = { typescript: "ts", javascript: "js", "node.js": "nodejs", node: "nodejs", python: "py", shell: "bash", "c++": "cpp", "c#": "cs", golang: "go", postgresql: "postgres", "next.js": "nextjs", "vue.js": "vue", tailwind: "tailwind", tailwindcss: "tailwind", "github actions": "githubactions", kubernetes: "kubernetes", k8s: "kubernetes" };
const wanted = (C.stack || []).map((s) => ICON[s.toLowerCase()] || s.toLowerCase().replace(/[^a-z0-9]/g, ""));
// Unknown ids render as blank slots on skillicons, so validate against its live list (short-name aliases included).
// Set NGP_OFFLINE=1 (selftest does) or lose the network → keep everything.
const SHORT = "js,ts,py,tailwind,vue,nuxt,go,cf,wasm,postgres,k8s,next,mongo,md,ps,ai,pr,ae,scss,sc,net,gatsbyjs,gql,vlang,amazonwebservices,bots,express,googlecloud,mui,windi,unreal,nest,ktorio,pwsh,au,rollup,rxjs,rxjava,ghactions,sklearn".split(",");
let known = null;
if (!process.env.NGP_OFFLINE) {
  try {
    const r = await fetch("https://skillicons.dev/api/icons", { signal: AbortSignal.timeout(4000) });
    if (r.ok) known = new Set([...(await r.json()), ...SHORT]);
  } catch { /* offline: no filtering */ }
}
const icons = known ? wanted.filter((i) => known.has(i)) : wanted;
const dropped = wanted.filter((i) => !icons.includes(i));
if (dropped.length) console.warn(`stack: no skillicons icon for ${dropped.join(", ")} (listed in alt text only)`);

// Hosted stats (opt-in; endpoints are often rate-limited).
const enc = encodeURIComponent(U);
const stat = (path, dq, lq, alt) => `<td valign="top">${pic(path + dq, path + lq, `width="400" alt="${alt}"`)}</td>`;
const stats_html = [
  stat(`https://github-readme-stats.vercel.app/api?username=${enc}&show_icons=true&hide_border=true`, "&theme=github_dark", "&theme=default", "GitHub stats"),
  stat(`https://streak-stats.demolab.com?user=${enc}&hide_border=true`, "&theme=github-dark-blue", "&theme=default", "Streak"),
  stat(`https://github-readme-stats.vercel.app/api/top-langs/?username=${enc}&layout=compact&hide_border=true`, "&theme=github_dark", "&theme=default", "Top languages"),
].reduce((acc, c, i) => acc + (i === 2 ? "\n</tr><tr>\n" : i ? "\n" : "") + c, "");

const snakeBase = `https://raw.githubusercontent.com/${enc}/${enc}/output/github-contribution-grid-snake`;
const snake_html = `<picture><source media="(prefers-color-scheme: dark)" srcset="${snakeBase}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="${snakeBase}.svg"><img src="${snakeBase}-dark.svg" width="846" alt="Contribution snake"></picture>`;

const footer_html = [siteHref && `<a href="${esc(siteHref)}">${esc(C.site.replace(/^https?:\/\//, ""))}</a>`, `<a href="https://github.com/${enc}?tab=repositories">all repositories</a>`, term && `<a href="${esc(term)}">live terminal</a>`, "assets refresh daily via GitHub Actions"].filter(Boolean).join(" · ");

const view = {
  name: C.name, tagline: C.tagline,
  hero: heroOn, hero_html: mAsset("hero", `width="846" alt="${esc(`${C.name} — ${C.tagline || ""}`)}"`),
  ascii_html: asset("ascii-portrait", `width="276" alt="ASCII portrait of ${esc(C.name)}"`),

  // A bare <img> on GitHub links to the raw image; always wrap the icon row.
  stack_href: term ? `${term}/?cmd=stack` : "#-tech-stack", // GitHub slug of "💻 Tech Stack" (emoji dropped → leading "-")
  socials: S.socials && socials, socials_html: socials,
  about_row: aboutRowOn, about_row_html,
  about: !aboutRowOn && (about.length || S.ascii), ascii: S.ascii, about_html: about.map((x) => `<li>${x}</li>`).join("\n"),
  cards: S.neofetch || heatOn || ctaOn, cards_html,
  monthly: S.monthly, monthly_html: mAsset("activity", `width="846" alt="${esc(D ? `${D.total} contributions, by month` : "Contributions by month")}"`),
  // CTA card (render-terminal.mjs, config.terminal_variant): one <a> per image, so the whole card links to the site.
  terminal: S.terminal && term && !ctaOn, terminal_html: term ? `<a href="${esc(term)}">${asset("terminal", `width="846" alt="${termAlt}"`)}</a>` : "",
  projects: S.projects && rows.length, projects_html,
  stack: S.stack && icons.length, stack_icons: icons.join(","), stack_perline: Math.min(icons.length, 15) || 1, stack_list: (C.stack || []).join(", "),
  stats: S.stats === "hosted", stats_html,
  snake: S.snake, snake_html,
  activity: S.activity, activity_html: activityBlock(A?.events || []),
  footer: S.footer, footer_html,
};
const md = render(readFileSync(join(TEMPLATES, "README.template.md"), "utf8"), view).replace(/\n{3,}/g, "\n\n").trim() + "\n";
if (/<h[12][\s>]|\sstyle=/i.test(md)) throw new Error("README contains <h1>/<h2> or inline style= — template bug");
write(OUT, md);
warnMissing(md, outDir, existsSync, join);
