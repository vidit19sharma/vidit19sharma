// About bullets for the about.md tile. Pure: plain text in, [{emoji, text, href?, strong?}] out (renderer escapes).
// Derivation mirrors build-readme.mjs, minus what sits next to the tile: tagline (hero), location/site (neofetch),
// terminal link (CTA / terminal card). An explicit config.about[] wins verbatim. Max 5.
const EMOJI = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\uFE0F\u200D\p{Extended_Pictographic})*\uFE0F?)\s*/u;

export function aboutBullets({ config: C = {}, audit: A = null, data: D = null } = {}) {
  if (C.about?.length) {
    return C.about.slice(0, 5).map((b) => {
      if (b && typeof b === "object") return { emoji: b.emoji || "", text: String(b.text || ""), ...(b.href ? { href: b.href } : {}) };
      const s = String(b), m = s.match(EMOJI);
      return m ? { emoji: m[1], text: s.slice(m[0].length) } : { emoji: "", text: s };
    });
  }
  const S = { hero: "session", neofetch: true, terminal: true, ...C.sections };
  const repo = (n) => A?.repos?.find((r) => r.name.toLowerCase() === n.toLowerCase()) || {};
  const desc = (p) => p.description || repo(p.repo).description || "";
  const feat = (C.projects || []).slice(0, 3);
  const U = A?.user || A?.profile || {};
  const count = {};
  for (const r of A?.repos || []) if (r.language && !r.fork) count[r.language] = (count[r.language] || 0) + 1;
  const langs = (D?.languages?.length ? D.languages.map((l) => l.name) : Object.keys(count).sort((x, y) => count[y] - count[x])).slice(0, 3);
  const year = U.created_at && String(U.created_at).slice(0, 4);
  const data = [U.public_repos != null && `${U.public_repos} public repos${year ? ` since ${year}` : ""}`, langs.length && langs.join(", ")].filter(Boolean).join(" · ");
  const heroOn = !!S.hero && S.hero !== "none";
  const term = C.links?.terminal;
  const termCard = !!term && S.terminal !== false && ["cta", "split", "marquee", undefined].includes(C.terminal_variant);
  const site = C.site || C.links?.website;
  return [
    !heroOn && (C.tagline || C.bio) && { emoji: "🌱", text: C.tagline || C.bio },
    feat[0] && { emoji: "🏗️", text: `Building ${feat[0].repo}${desc(feat[0]) ? ` — ${desc(feat[0])}` : ""}`, strong: [feat[0].repo] },
    feat.length > 1 && { emoji: "🧩", text: `Also shipping ${feat.slice(1).map((p) => p.repo).join(" and ")}`, strong: feat.slice(1).map((p) => p.repo) },
    data && { emoji: "📦", text: data },
    C.stack?.length && { emoji: "💬", text: `Ask me about ${C.stack.slice(0, 3).join(", ")}` },
    S.neofetch === false && (C.location || site) && { emoji: "📍", text: [C.location, site && site.replace(/^https?:\/\//, "").replace(/\/$/, "")].filter(Boolean).join(" · "), ...(site ? { href: /^https?:/.test(site) ? site : `https://${site}` } : {}) },
    term && !termCard && { emoji: "⌨️", text: "Try the interactive terminal", href: /^https?:/.test(term) ? term : `https://${term}` },
  ].filter(Boolean).slice(0, 5);
}
