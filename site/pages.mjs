// HTML templates for the static site. build.mjs calls these with the season data.
// Every sentence that states a date is generated from seasons.js, so the copy can't drift from the data.

export const SITE = "https://infiniteseasons.com";

// `S` is window.Seasons from render.js, loaded by build.mjs with the display zone fixed to Pacific.
let S;
export function init(seasons) { S = seasons; }

const esc = s => S.esc(s);

// A date the reader's browser re-renders in their own zone (live.js). Calendar-only dates stay as-is,
// and so do the dates of a game that runs its seasons region by region (g.regional).
function when(s, g) {
  return s ? `<time datetime="${esc(s)}"${S.isDateOnly(s) || g && g.regional ? "" : " data-local"}>${S.fmtDay(s, g)}</time>` : "";
}

// For a game that runs its seasons region by region: which region the dates and countdowns are for.
const inRegion = g => g.regional ? ` in the ${esc(g.regional)}` : "";
const regionNote = g => g.regional
  ? `<p class="region-note">${esc(g.game)} seasons start and end region by region. Dates and countdowns here are for the ${esc(g.regional)}.</p>` : "";

const seasonPath = (g, s) => `/${g.id}/season-${s.season}`;
const seasonLabel = (g, s) => `${g.prefix} ${s.season}`;
const days = n => `${n} day${n === 1 ? "" : "s"}`;

// End-date phrase for prose. Estimates always carry "~" and <em>.
function endPhrase(g, v) {
  const end = S.endOf(v);
  if (!end) return "No end date has been announced.";
  // live.js flips the verb when the end passes, so the sentence never disagrees with the card between builds.
  if (!end.est) return `It <span data-ends="${esc(v.end)}">${S.ended(v, Date.now()) ? "ended" : "ends"}</span> on ${when(v.end, g)}.`;
  const date = `<em>~${S.fmtT(end.t, g)}</em>`;
  if (v.endEstimate) return `${cap(g.publisher)} hasn't announced an end date. Our estimate is ${date}: ${esc(v.note || "")}`;
  return `${cap(g.publisher)} hasn't announced an end date. ${estimateBasis(g, v)}, so we estimate it ends around ${date}.`;
}

function estimateBasis(g, v) {
  const finished = (g.seasons || []).filter(s => S.finishedDays(s, Date.now()) != null).length;
  return finished >= 3
    ? `Recent seasons have lasted ${days(v.typicalDays)} (the median of the last ${Math.min(6, finished)} finished seasons)`
    : `Seasons usually last about ${days(v.typicalDays)}`;
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const notPublished = g => `<span title="${esc(cap(g.publisher))} didn't publish an exact end date">Not published</span>`;

// ---------- layout ----------

export function layout({ title, description, path, body, game, crumbs, data, noindex }) {
  const url = SITE + path;
  const ld = crumbs ? `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: crumbs.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + p })),
  })}</script>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Infinite Seasons">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta name="theme-color" content="#0d0b0a">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230d0b0a'/%3E%3Ctext x='16' y='23' font-family='Georgia,serif' font-size='22' font-weight='700' text-anchor='middle' fill='%23d8b56a'%3E%E2%88%9E%3C/text%3E%3C/svg%3E">
<link rel="stylesheet" href="/cards.css">
<link rel="stylesheet" href="/site.css">
${ld}
</head>
<body>
<header class="site-header">
  <div class="wrap">
    <a class="wordmark" href="/">Infinite <span>Seasons</span></a>
    <nav aria-label="Games">${data.games.map(g =>
      `<a href="/${g.id}" style="--accent:${esc(g.accent)}"${game && game.id === g.id ? ' aria-current="page"' : ""}>${esc(g.tag)}</a>`).join("")}</nav>
  </div>
</header>
<main class="wrap">
${crumbs ? `<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([name, p], i) =>
  i === crumbs.length - 1 ? esc(name) : `<a href="${p}">${esc(name)}</a> › `).join("")}</nav>` : ""}
${body}
</main>
${footer(data, game)}
<script src="/seasons.js"></script>
<script src="/render.js"></script>
<script src="/live.js"></script>
</body>
</html>
`;
}

function footer(data, game) {
  const games = game ? [game] : data.games;
  const links = games.filter(g => g.link).map(g =>
    `<a href="${esc(g.link)}" target="_blank" rel="noopener">${esc(g.tag)} (${esc(S.hostOf(g.link))})</a>`).join(" · ");
  const seasonsNote = `<p>How end dates work: if the developer has announced an end date, that date is shown. If not, we show an estimate marked <em>~</em> in orange: either a date reported but not yet confirmed (for example from in-game data), or the start date plus the median length of that game's recent seasons. Estimates are never official. Dates are shown in your local time zone${!game || game.regional ? `, except for games whose seasons start region by region: those show the announced calendar date` : ""}.</p>`;
  const roadmapNote = `<p>How roadmap dates work: a date is shown only when the developer has announced it. When the roadmap only names a time of year, such as "Winter", we show that marked <em>~</em> in orange and never turn it into a date. Dates are shown in your local time zone.</p>`;
  const notes = (!game || !game.milestones ? seasonsNote : "") + (!game || game.milestones ? roadmapNote : "");
  return `<footer class="site-footer">
  <div class="wrap">
    <p class="checked" id="checked" data-verified="${esc(data.verified)}" hidden></p>
    ${notes}
    <p class="sources">Sources: ${links}</p>
    <p class="fine">Infinite Seasons is an independent fan project and is not affiliated with Blizzard Entertainment or the Project Diablo 2 team. Data checked ${S.fmtDay(data.verified)}.</p>
  </div>
</footer>`;
}

// Cards are pre-rendered for crawlers and re-rendered live by live.js.
// `milestone` pins a roadmap game's card to one milestone; otherwise it shows the next one.
// `season` pins a season game's card to that season number; otherwise it shows the current season.
function cards(games, now, href, extraClass = "", milestone, season) {
  return `<section class="cards ${extraClass}" data-cards="${games.map(g => g.id).join(",")}" data-href="${href}"${milestone ? ` data-milestone="${esc(milestone)}"` : ""}${season != null ? ` data-season="${esc(season)}"` : ""} aria-label="${milestone || season != null || games.some(g => g.milestones) ? "Countdown" : "Current seasons"}">${
    games.map(g => S.card(g, now, { headingTag: "h2", href: S.hrefFrom(href), milestone, season })).join("")}</section>`;
}

function seasonTable(g, list, now) {
  const cur = S.view(g, now);
  return `<div class="table-wrap"><table class="seasons">
<thead><tr><th>Season</th><th>Name</th><th>Start</th><th>End</th><th class="num">Length</th></tr></thead>
<tbody>${list.map(s => {
    const len = S.finishedDays(s, now);
    const isCur = s.season === cur.season;
    const end = s.end ? when(s.end, g) : isCur ? (() => {
      const e = S.endOf({ ...s, typicalDays: cur.typicalDays });
      return e ? `<em>~${S.fmtT(e.t, g)}</em>` : "TBA";
    })() : S.parseT(s.start) <= now ? notPublished(g) : "TBA";
    const lenCell = len != null ? days(len) : isCur && S.parseT(s.start) <= now
      ? `${days(S.dayNumber(s, now))} so far` : "";
    return `<tr${isCur ? ' class="current"' : ""}><td><a href="${seasonPath(g, s)}">Season ${s.season}</a></td><td class="name">${esc(s.name || "")}</td><td>${when(s.start, g)}</td><td>${end}</td><td class="num">${lenCell}</td></tr>`;
  }).join("\n")}</tbody></table></div>`;
}

function sourcesList(urls) {
  urls = [...new Set(urls || [])];
  if (!urls.length) return "";
  return `<section class="block"><h2>Sources</h2><ul class="sources-list">${urls.map(u =>
    `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></li>`).join("")}</ul></section>`;
}

// ---------- pages ----------

export function home(data, now) {
  return layout({
    data, path: "/",
    title: "Diablo Season Countdowns: D2R, PD2, Diablo III, Diablo IV | Infinite Seasons",
    description: "Current season, start date, end date and live countdown for the D2R ladder, Project Diablo 2, Diablo III and Diablo IV, plus the WoW Forever roadmap. Estimated dates are marked as estimates.",
    body: `<section class="hero">
    <h1>When does the current Diablo season end?</h1>
    <p>Live countdowns for the Diablo II: Resurrected ladder, Project Diablo&nbsp;2, Diablo&nbsp;III and Diablo&nbsp;IV, plus the <a href="/wow-forever">World of Warcraft: Forever roadmap</a>. Estimates are marked <em>~</em> in orange; every other date is confirmed.</p>
    <p class="meta">Data checked ${S.fmtDay(data.verified)}</p>
  </section>
  ${cards(data.games, now, "/{id}")}
  <section class="block calendar" aria-labelledby="calendar">
    <h2 id="calendar">Coming up across all games</h2>
    <p class="cal-lede">Every season start and end and every roadmap date for the next six months. Estimates are marked <em>~</em> in orange.</p>
    <div data-calendar>${S.calendar(data, now)}</div>
  </section>`,
  });
}

export function hub(data, g, now) {
  if (g.milestones) return roadmap(data, g, now);
  const v = S.view(g, now);
  const n = v.season;
  const title = g.hubTitle.replace("{n}", n);
  const recent = [...g.seasons].reverse().slice(0, 6);
  const nextN = n + 1;
  const nextText = v.next
    ? `<p>${esc(seasonLabel(g, v.next))}${v.next.name ? ` (${esc(v.next.name)})` : ""} has been announced and starts on ${when(v.next.start, g)}${inRegion(g)}.</p>`
    : `<p>${esc(g.prefix)} ${nextN} has not been announced yet. We add it as soon as ${esc(g.publisher)} confirms a date.</p>${gapSentence(g)}`;
  return layout({
    data, game: g, path: `/${g.id}`,
    crumbs: [["Home", "/"], [g.tag, `/${g.id}`]],
    title: `${title} | Infinite Seasons`,
    description: `${seasonLabel(g, v)}${v.name ? ` (${v.name})` : ""} start date, end date and live countdown, plus every past ${g.game} season.`,
    body: `<header class="page-head">
    <h1>${esc(title)}</h1>
    <p>${esc(seasonLabel(g, v))}${v.name ? ` (${esc(v.name)})` : ""} started on ${when(v.start, g)}. ${endPhrase(g, v)}</p>
    ${regionNote(g)}
  </header>
  ${cards([g], now, "/{id}/season-{n}", "single-card")}
  <section class="block prose"><h2>Next season</h2>${nextText}</section>
  <section class="block"><h2>Recent seasons</h2>${seasonTable(g, recent, now)}
    <p class="more"><a href="/${g.id}/history">All ${g.seasons.length} seasons, with a chart of season lengths →</a></p></section>
  ${sourcesList(v.sources)}`,
  });
}

// "New seasons usually start N days after the previous one ends", if the data supports it.
function gapSentence(g) {
  const gaps = [];
  for (let i = 1; i < g.seasons.length; i++) {
    const a = g.seasons[i - 1], b = g.seasons[i];
    if (a.end && b.start) gaps.push(Math.round((S.parseT(b.start) - S.parseT(a.end)) / S.DAY));
  }
  const recent = gaps.slice(-6);
  if (recent.length < 3) return "";
  const m = S.median(recent);
  return `<p>${m <= 0
    ? "Recently, each new season has started as soon as the previous one ended."
    : `Recently, new seasons have started a median of ${days(m)} after the previous one ended.`}</p>`;
}

// Search snippet with the actual dates, worded for the season's state. Estimates carry "~" here too.
function seasonDescription(g, s, v, { label, isCur, started, len }) {
  const full = label + (s.name ? ` (${s.name})` : ""), start = S.fmtDay(s.start, g);
  const where = g.regional ? ` in the ${g.regional}` : "";
  const extra = s.theme ? " Dates, length and what's new." : " Dates and length.";
  if (!started) return `${full} starts on ${start}${where}. ${g.regional ? "Live countdown to the start." : "Countdown and start time in your time zone."}`;
  if (len != null) return `${full} ran from ${start} to ${S.fmtDay(s.end, g)}, lasting ${days(len)}.${extra}`;
  if (!isCur) return `${full} started on ${start}. ${cap(g.publisher)} didn't publish an exact end date.${extra}`;
  const end = S.endOf(v);
  const ends = !end ? "No end date has been announced yet."
    : end.est ? `No end date announced yet; estimated end ~${S.fmtT(end.t, g)}.`
    : `It ends on ${S.fmtDay(v.end, g)}.`;
  return `${full} started on ${start}. ${ends} Live countdown${s.theme ? " and what's new" : ""}.`;
}

export function season(data, g, i, now) {
  const s = g.seasons[i];
  const prev = g.seasons[i - 1], next = g.seasons[i + 1];
  const v = S.view(g, now);
  const isCur = s.season === v.season;
  const started = S.parseT(s.start) <= now;
  const len = S.finishedDays(s, now);
  const typical = v.typicalDays;
  // The card (which carries the season's note) is shown for the current season and for one that hasn't started.
  const showCard = isCur || !started;
  const label = seasonLabel(g, s);
  const named = label + (s.name ? `: ${s.name}` : "");

  let lede;
  if (!started) lede = `${esc(label)} starts on ${when(s.start, g)}${inRegion(g)}.`;
  else if (len != null) lede = `${esc(label)} started on ${when(s.start, g)} and ended on ${when(s.end, g)}, lasting ${days(len)}.`;
  else if (!isCur) lede = `${esc(label)} started on ${when(s.start, g)}. ${cap(esc(g.publisher))} didn't publish an exact end date${next ? `; ${esc(seasonLabel(g, next))} started on ${when(next.start, g)}` : ""}.`;
  else lede = `${esc(label)} started on ${when(s.start, g)}. ${endPhrase(g, v)}`;

  let compare = "";
  if (len != null && typical) {
    const d = len - typical;
    compare = `<p>That is ${d === 0 ? "exactly the" : `${days(Math.abs(d))} ${d > 0 ? "longer than the" : "shorter than the"}`} median length of recent ${esc(g.game)} seasons (${days(typical)}).</p>`;
  }

  const endCell = s.end ? when(s.end, g) : isCur ? (() => {
    const e = S.endOf(v);
    return e ? `<em>~${S.fmtT(e.t, g)}</em> (estimate)` : "Not announced";
  })() : started ? notPublished(g) : "Not announced";
  const lenCell = len != null ? days(len)
    : isCur ? `${days(S.dayNumber(s, now))} so far`
    : started ? "Unknown" : "Not started";

  const rows = [
    ["Start", when(s.start, g)], ["End", endCell], ["Length", lenCell],
    s.patch && ["Patch", esc(s.patch)], s.theme && ["Theme", esc(s.theme)],
  ].filter(Boolean);

  return layout({
    data, game: g, path: seasonPath(g, s),
    crumbs: [["Home", "/"], [g.tag, `/${g.id}`], [`Season ${s.season}`, seasonPath(g, s)]],
    title: `${label}${s.name ? ` (${s.name})` : ""}: Start and End Date | Infinite Seasons`,
    description: seasonDescription(g, s, v, { label, isCur, started, len }),
    body: `<header class="page-head">
    <h1>${esc(named)}</h1>
    <p>${lede}</p>
    ${regionNote(g)}
  </header>
  ${showCard ? cards([g], now, "/{id}", "single-card", undefined, s.season) : ""}
  <section class="block"><h2>Dates</h2><dl class="facts">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join("")}</dl></section>
  ${compare || s.note && !showCard ? `<section class="block prose">${compare}${s.note && !showCard ? `<p>${esc(s.note)}</p>` : ""}</section>` : ""}
  <nav class="pager" aria-label="Other seasons">
    ${prev ? `<a href="${seasonPath(g, prev)}"><small>← Previous</small>Season ${prev.season}${prev.name ? `: ${esc(prev.name)}` : ""}</a>` : "<span></span>"}
    ${next ? `<a href="${seasonPath(g, next)}" style="text-align:right"><small>Next →</small>Season ${next.season}${next.name ? `: ${esc(next.name)}` : ""}</a>` : `<a href="/${g.id}" style="text-align:right"><small>Next →</small>Current season and countdown</a>`}
  </nav>
  <p class="more"><a href="/${g.id}/history">All ${esc(g.game)} seasons →</a></p>
  ${sourcesList(s.sources)}`,
  });
}

export function history(data, g, now) {
  const v = S.view(g, now);
  const done = g.seasons.filter(s => S.finishedDays(s, now) != null);
  const lens = done.map(S.lengthDays);
  const shortest = done[lens.indexOf(Math.min(...lens))], longest = done[lens.indexOf(Math.max(...lens))];
  const facts = done.length >= 3
    ? ` Finished seasons lasted a median of ${days(S.median(lens))}. The shortest was Season ${shortest.season} (${days(S.lengthDays(shortest))}) and the longest was Season ${longest.season} (${days(S.lengthDays(longest))}).`
    : "";
  return layout({
    data, game: g, path: `/${g.id}/history`,
    crumbs: [["Home", "/"], [g.tag, `/${g.id}`], ["History", `/${g.id}/history`]],
    title: `${g.prefix} History: Every Start and End Date | Infinite Seasons`,
    description: `Start date, end date and length of every ${g.prefix.toLowerCase()} from Season ${g.seasons[0].season} to Season ${v.season}.`,
    body: `<header class="page-head">
    <h1>${esc(g.prefix)} history</h1>
    <p>${g.seasons.length} seasons since ${when(g.seasons[0].start, g)}.${facts}</p>
    ${regionNote(g)}
  </header>
  ${done.length >= 3 ? `<section class="block"><h2>Season length</h2>${chart(g, now)}</section>` : ""}
  <section class="block"><h2>All seasons</h2>${seasonTable(g, [...g.seasons].reverse(), now)}</section>
  <section class="block prose"><h2>How we estimate end dates</h2>
    <p>When ${esc(g.publisher)} hasn't announced an end date, we estimate it as the start date plus the median length of the last six finished seasons${v.typicalDays ? ` (currently ${days(v.typicalDays)})` : ""}. If a date has been reported but not confirmed, for example from in-game data, we show that instead. Either way the date is marked <em>~</em> and shown in orange until it is official.</p>
  </section>
  ${sourcesList(g.seasons.flatMap(s => s.sources || []))}`,
  });
}

// Column chart of season lengths. Static SVG: one series in the game's accent, 4px rounded tops,
// square at the baseline, hairline gridlines, text in text colours, a <title> tooltip per column.
// The ongoing season is drawn as an outline ("so far"). The table below is the accessible view.
function chart(g, now) {
  const v = S.view(g, now);
  const items = g.seasons.filter(s => S.finishedDays(s, now) != null || s.season === v.season && S.parseT(s.start) <= now).map(s => {
    const len = S.finishedDays(s, now);
    return { s, len: len != null ? len : S.dayNumber(s, now), live: len == null };
  });
  // R leaves room for the median label to the right of the plot, clear of the columns.
  const W = 760, H = 260, L = 36, R = 64, T = 12, B = 28;
  const max = Math.max(...items.map(d => d.len));
  const step = max > 200 ? 100 : max > 100 ? 50 : 25;
  const top = Math.ceil(max / step) * step;
  const y = d => T + (H - T - B) * (1 - d / top);
  const band = (W - L - R) / items.length;
  const bw = Math.min(24, band - 2);
  const r = Math.min(4, bw / 2);
  const ticks = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  const labelEvery = Math.ceil(items.length / 20);
  const median = S.median(items.filter(d => !d.live).map(d => d.len));

  const cols = items.map((d, i) => {
    const x = L + band * i + (band - bw) / 2, y0 = y(0), y1 = y(d.len);
    const path = `M${x},${y0}V${y1 + r}a${r},${r} 0 0 1 ${r},${-r}h${bw - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y0}Z`;
    const tip = `Season ${d.s.season}${d.s.name ? ` (${d.s.name})` : ""}: ${d.live ? `${days(d.len)} so far` : days(d.len)}`;
    const label = i % labelEvery === 0 || i === items.length - 1
      ? `<text x="${x + bw / 2}" y="${H - B + 16}" text-anchor="middle">${d.s.season}</text>` : "";
    return `<g><title>${esc(tip)}</title><rect x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" fill="transparent"/>` +
      (d.live
        ? `<path d="${path}" fill="none" stroke="${esc(g.accent)}" stroke-width="1.5" stroke-dasharray="4 3"/>`
        : `<path d="${path}" fill="${esc(g.accent)}"/>`) + `${label}</g>`;
  }).join("");

  return `<figure class="chart">
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Length in days of each ${esc(g.prefix.toLowerCase())}; the table below lists every value.">
<g font-size="11" fill="#9a8c7a" font-family="Segoe UI, system-ui, sans-serif">
${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" stroke="#2c241c" stroke-width="1"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}
${median ? `<line x1="${L}" x2="${W - R}" y1="${y(median)}" y2="${y(median)}" stroke="#cfc3b2" stroke-width="1" opacity=".6"/><text x="${W - R + 6}" y="${y(median) - 2}" fill="#cfc3b2">median</text><text x="${W - R + 6}" y="${y(median) + 11}" fill="#cfc3b2">${median} days</text>` : ""}
${cols}
</g>
</svg>
<figcaption>Days per season, by season number. ${items.some(d => d.live) ? `The outlined column is the current season so far.` : ""} Hover a column for details.</figcaption>
</figure>`;
}

// ---------- roadmap games (milestones instead of seasons) ----------

const milestonePath = (g, m) => `/${g.id}/${m.id}`;
const STATUS = { upcoming: "Upcoming", today: "Today", live: "Live now", done: "Released", tba: "No date yet", late: "No date yet; window passed" };
const firstSentence = s => (s || "").split(/(?<=\.)\s/)[0];
const milestoneLink = (g, m) => m.page ? `<a href="${milestonePath(g, m)}">${esc(m.title)}</a>` : esc(m.title);

// When a milestone happens, for prose: <time> dates, or the roadmap window as an estimate.
function mWhen(m) {
  if (!m.start) return `<em>~${esc(m.window.label)}</em>`;
  return when(m.start) + (m.end ? ` to ${when(m.end)}` : "");
}

// The one sentence that states a milestone's date, worded for its state.
// plain: text for <meta> descriptions (estimates still carry "~").
function dateSentence(g, m, now, plain) {
  const pub = cap(g.publisher);
  const d = plain ? (m.start ? S.fmtDay(m.start) + (m.end ? ` to ${S.fmtDay(m.end)}` : "") : `~${m.window.label}`) : mWhen(m);
  const t = plain ? m.title : `<b>${esc(m.title)}</b>`;
  const noTime = !plain && m.start && S.isDateOnly(m.start) ? ` The time of day hasn't been announced.` : "";
  switch (S.milestoneState(m, now)) {
    case "upcoming": return `${t}: ${d}, announced by ${pub}.${noTime}`;
    case "today": return `${t}: today, ${d}.${noTime}`;
    case "live": return `${t}: live now, ${d}.`;
    case "done": return `${t}: released on ${d}.`;
    case "late": return `${t}: no date yet. ${pub}'s roadmap placed it in ${d}, and that has passed.`;
    default: return `${t}: no date yet. ${pub}'s roadmap places it in ${d}.`;
  }
}

function roadmap(data, g, now) {
  const next = S.nextMilestone(g, now);
  const pub = cap(g.publisher);
  const launch = g.milestones.find(m => m.id === "launch");
  const launched = launch && S.milestoneState(launch, now) !== "upcoming";
  const pvp = g.milestones.filter(m => (m.contents || []).some(c => /pvp season/i.test(c)));
  const items = g.milestones.map(m => {
    const st = S.milestoneState(m, now);
    const src = (m.sources || []).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(u)}">${i + 1}</a>`).join(" ");
    return `<li class="${m === next ? "next" : ""} ${st}">
      <div class="when">${mWhen(m)}</div>
      <div class="what">
        <h3>${milestoneLink(g, m)}</h3>
        ${m.contents?.length ? `<ul>${m.contents.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
        <p class="meta"><span class="status">${STATUS[st]}</span>${src ? ` · Source ${src}` : ""}</p>
      </div>
    </li>`;
  }).join("");
  return layout({
    data, game: g, path: `/${g.id}`,
    crumbs: [["Home", "/"], [g.tag, `/${g.id}`]],
    title: `${g.hubTitle} | Infinite Seasons`,
    description: `${dateSentence(g, next, now, true)} Every ${g.game} release date from ${pub}'s roadmap, with sources. Items without a date are marked ~.`,
    body: `<header class="page-head">
    <h1>${esc(g.hubTitle)}</h1>
    <p>${launch ? `${esc(g.game)} ${launched ? "launched" : "launches"} on ${mWhen(launch)}. ` : ""}Next on ${esc(pub)}'s roadmap: ${dateSentence(g, next, now)}</p>
  </header>
  ${cards([g], now, "/{id}/{m}", "single-card")}
  <section class="block"><h2>Roadmap</h2><ol class="roadmap" style="--accent:${esc(g.accent)}">${items}</ol>
    <p class="more">${pub}'s roadmap notes that content and timing are subject to change. We re-check it against ${pub}'s announcements and update this page when a date is announced or moves. Data checked ${S.fmtDay(data.verified)}.</p></section>
  ${pvp.length ? `<section class="block prose"><h2>PvP seasons</h2><p>${esc(pub)} hasn't published PvP season dates for ${esc(g.game)}. The roadmap lists a PvP season refresh in ${pvp.map(m => `the ${milestoneLink(g, m)} (${mWhen(m)})`).join(" and ")}.</p></section>` : ""}
  <section class="block prose"><h2>Dates and estimates</h2>
    <p>A date appears here only after ${esc(pub)} announces it. For items the roadmap only places in a time of year, we show that time of year marked <em>~</em> in orange and don't guess a day. Dates are shown in your time zone; where ${esc(pub)} gave only a calendar date, that date is shown as given, and day counts follow US Pacific time.</p>
  </section>
  ${sourcesList(g.milestones.flatMap(m => m.sources || []))}`,
  });
}

export function milestone(data, g, m, now) {
  const st = S.milestoneState(m, now);
  const pages = g.milestones.filter(x => x.page);
  const i = pages.indexOf(m), prev = pages[i - 1], next = pages[i + 1];
  const pub = cap(g.publisher);
  const time = !m.start ? null : S.isDateOnly(m.start) ? "Not announced" : `${S.fmtDateTime.format(S.parseT(m.start))} Pacific`;
  const rows = [
    ["Date", m.start ? when(m.start) + (m.end ? ` to ${when(m.end)}` : "") : "Not announced"],
    time && ["Time", time],
    m.window && ["Roadmap window", `<em>~${esc(m.window.label)}</em> (estimate, not a date)`],
    ["Status", STATUS[st]],
    ["Source", m.confidence === "official" ? `${esc(pub)} (official)` : m.confidence === "secondary" ? "Guide sites and wikis only" : "Sources disagree"],
  ].filter(Boolean);
  return layout({
    data, game: g, path: milestonePath(g, m),
    crumbs: [["Home", "/"], [g.tag, `/${g.id}`], [m.title, milestonePath(g, m)]],
    title: `${m.pageTitle} | Infinite Seasons`,
    description: `${g.tag} ${dateSentence(g, m, now, true).replace(/^./, c => c.toLowerCase())} ${firstSentence(m.summary)}`,
    body: `<header class="page-head">
    <h1>${esc(m.pageTitle)}</h1>
    <p>${dateSentence(g, m, now)}</p>
  </header>
  ${cards([g], now, "/{id}", "single-card", m.id)}
  <section class="block prose"><p>${esc(m.summary)}</p>${!m.start ? `<p>We'll add the date as soon as ${esc(pub)} announces it. Until then this page shows the roadmap's own wording, marked <em>~</em>, and doesn't guess a day.</p>` : ""}</section>
  ${m.contents?.length ? `<section class="block"><h2>What's included</h2><ul class="contents">${m.contents.map(c => `<li>${esc(c)}</li>`).join("")}</ul></section>` : ""}
  <section class="block"><h2>Dates</h2><dl class="facts">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join("")}</dl></section>
  <nav class="pager" aria-label="Other roadmap items">
    ${prev ? `<a href="${milestonePath(g, prev)}"><small>← Earlier</small>${esc(prev.title)}</a>` : "<span></span>"}
    ${next ? `<a href="${milestonePath(g, next)}" style="text-align:right"><small>Later →</small>${esc(next.title)}</a>` : "<span></span>"}
  </nav>
  <p class="more"><a href="/${g.id}">Full ${esc(g.tag)} roadmap, every date →</a></p>
  ${sourcesList(m.sources)}`,
  });
}

export function notFound(data) {
  return layout({
    data, path: "/404", noindex: true,
    title: "Page not found | Infinite Seasons",
    description: "This page doesn't exist.",
    body: `<header class="page-head"><h1>Page not found</h1>
    <p>That page doesn't exist. Try one of the games: ${data.games.map(g => `<a href="/${g.id}">${esc(g.game)}</a>`).join(", ")}.</p></header>`,
  });
}
