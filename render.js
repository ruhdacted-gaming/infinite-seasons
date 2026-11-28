// Shared season rendering for the desktop widget (widget.html), the site pages, and the build (build.mjs).
// Reads window.SEASON_DATA (seasons.js) and exposes helpers on window.Seasons.
// Keep the data accuracy rules: estimates always carry "~" and the .est / <em> styling.
(function () {
  const DAY = 86400000;
  // The build sets window.SEASONS_TZ so pre-rendered HTML uses one fixed zone; browsers use local time.
  const TZ = window.SEASONS_TZ || undefined;
  const fmtDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: TZ });
  const fmtDateUTC = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const fmtDateTime = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
  const fmtClock = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
  const fmtDatePacific = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });
  const fmtMonthDayUTC = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  // Dates without a time ("2024-05-14") are calendar dates. Pin them to noon UTC so they
  // land on the same calendar day in every time zone.
  const isDateOnly = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const parseT = s => s == null ? NaN : Date.parse(isDateOnly(s) ? s + "T12:00:00Z" : s);

  // Format an exact time as a date in the display zone. A game with `regional` set runs its seasons
  // region by region and stores that region's (Pacific) times, so its dates are shown as the
  // Pacific calendar date for every reader instead of being shifted into the reader's zone.
  function fmtT(t, g) {
    return (g && g.regional ? fmtDatePacific : fmtDate).format(t);
  }

  // Format a date string: calendar dates as-is, exact times as fmtT does.
  function fmtDay(s, g) {
    return isDateOnly(s) ? fmtDateUTC.format(parseT(s)) : fmtT(parseT(s), g);
  }

  // Length of a finished season in whole days, or null.
  function lengthDays(s) {
    if (!s.start || !s.end) return null;
    return Math.round((parseT(s.end) - parseT(s.start)) / DAY);
  }

  // Has an official end passed? A date-only end (time not announced) passes at the end of that
  // Pacific calendar day, so the season isn't called over while that day is still running.
  function ended(s, now = Date.now()) {
    if (!s.end) return false;
    return isDateOnly(s.end) ? daysUntil(s.end, now) < 0 : parseT(s.end) <= now;
  }

  // "Day N" of a running season: 24-hour days since the start, counting from 1. With a date-only end
  // the end time is unknown, so the count stops at the season's length instead of ticking over
  // partway through the last day.
  function dayNumber(s, now) {
    const n = Math.floor((now - parseT(s.start)) / DAY) + 1;
    return s.end && isDateOnly(s.end) ? Math.min(n, lengthDays(s)) : n;
  }

  // Length of a season whose end has passed, or null.
  const finishedDays = (s, now) => ended(s, now) ? lengthDays(s) : null;

  function median(xs) {
    if (!xs.length) return null;
    const a = [...xs].sort((x, y) => x - y), m = a.length >> 1;
    return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
  }

  // Typical season length: median of the last 6 finished seasons, or the game's typicalDays.
  function typicalDays(g, now) {
    const done = (g.seasons || []).map(s => finishedDays(s, now)).filter(d => d != null).slice(-6);
    return done.length >= 3 ? median(done) : g.typicalDays || null;
  }

  // The game merged with its current season: the latest season that has started
  // (or the first one, if none has). Adds prev/next neighbours and the typical length.
  // `season` pins the view to that season number instead, if the data has it.
  function view(g, now, season) {
    if (!g.seasons) return g;
    const list = g.seasons;
    let i = season == null ? -1 : list.findIndex(s => s.season === season);
    if (i < 0) list.forEach((s, j) => { if (parseT(s.start) <= now) i = j; });
    if (i < 0) i = 0;
    return { ...g, ...list[i], prev: list[i - 1] || null, next: list[i + 1] || null, typicalDays: typicalDays(g, now) };
  }

  // Official end wins. Otherwise endEstimate, otherwise start + typical length; both are estimates.
  function endOf(g) {
    if (g.end) return { t: parseT(g.end), est: false };
    if (g.endEstimate) return { t: parseT(g.endEstimate), est: true };
    if (g.typicalDays) return { t: parseT(g.start) + g.typicalDays * DAY, est: true };
    return null;
  }

  // "12d 4h" for long spans, "4h 12m" under a day.
  function span(ms) {
    ms = Math.max(0, ms);
    const d = Math.floor(ms / DAY), h = Math.floor(ms % DAY / 3600000), m = Math.floor(ms % 3600000 / 60000);
    return d >= 1 ? `${d}d ${h}h` : `${h}h ${m}m`;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
  }

  // Days since the data was last verified, or null if unknown.
  function dataAge(data, now) {
    return data.verified ? Math.floor((now - Date.parse(data.verified)) / DAY) : null;
  }

  // opts.headingTag: element used for the card title ("div" in the widget, "h2" on the site).
  // opts.href(g): if given, the card title links there.
  // opts.season: show this season number instead of the current one (a season's own page before it starts).
  function card(g, now, opts) {
    opts = opts || {};
    if (g.milestones) return milestoneCard(g, opts.milestone ? g.milestones.find(m => m.id === opts.milestone) : nextMilestone(g, now), now, opts);
    g = view(g, now, opts.season);
    const h = opts.headingTag || "div";
    const start = parseT(g.start);
    const end = endOf(g);
    // A countdown to an exact time is only right for the region whose times are stored.
    const where = g.regional ? ` (${g.regional})` : "";
    const dateOnlyEnd = end && !end.est && isDateOnly(g.end);
    let status, big, sub;

    if (now < start) {
      status = ["upcoming", "Upcoming"];
      big = span(start - now); sub = "until start" + where;
    } else if (!end) {
      status = ["live", "Live"];
      big = Math.floor((now - start) / DAY) + "d"; sub = "in, no end date";
    } else if (dateOnlyEnd && !ended(g, now)) {
      // Official end date without a time: count calendar days, never hours. The days are Pacific days,
      // so the last day is named by its date, not "today", which it may not be for the reader.
      status = ["live", "Live"];
      const d = daysUntil(g.end, now);
      big = d === 0 ? "Last day" : d;
      sub = d === 0 ? `${fmtMonthDayUTC.format(parseT(g.end))}${where}, time not announced` : (d === 1 ? "day left" : "days left") + where;
    } else if (now < end.t) {
      status = ["live", "Live"];
      const days = Math.ceil((end.t - now) / DAY);
      big = (end.est ? "~" : "") + (days > 1 ? days : span(end.t - now));
      sub = days > 1 ? "days left" : "left" + (end.est ? "" : where);
    } else if (end.est) {
      status = ["overdue", "Ending?"];
      big = Math.floor((now - start) / DAY) + "d"; sub = "in, past estimate";
    } else if (dateOnlyEnd) {
      // The end time was never announced, so count calendar days from the announced date.
      status = ["ended", "Ended"];
      const d = -daysUntil(g.end, now);
      big = d; sub = `${d === 1 ? "day" : "days"} since ${fmtMonthDayUTC.format(parseT(g.end))}${where}`;
    } else {
      status = ["ended", "Ended"];
      big = span(now - end.t); sub = "since end" + where;
    }

    let pct = end && now >= start ? Math.min(100, (now - start) / (end.t - start) * 100) : 0;
    if (dateOnlyEnd && now >= start) {
      // Progress in Pacific calendar days: the bar is full only once the end date has passed.
      const total = daysUntil(g.end, start) + 1;
      pct = ended(g, now) ? 100 : Math.max(0, (total - 1 - daysUntil(g.end, now)) / total * 100);
    }
    const endLabel = !end ? "TBA"
      : end.est ? `<em title="Estimate, not announced">~${fmtT(end.t, g)}</em>`
      : fmtDay(g.end, g);
    const dayN = now >= start && status[0] !== "ended" ? `Day ${dayNumber(g, now)}` : "";

    const events = (g.events || []).filter(e => parseT(e.end) > now).map(e => {
      const s = parseT(e.start), en = parseT(e.end);
      const when = now < s ? `starts in ${span(s - now)} · ${fmtDateTime.format(s)}`
        : `live · ends in ${span(en - now)}`;
      return `<div class="event"><b>${esc(e.label)}</b> — ${when}</div>`;
    }).join("");
    // Only announced seasons are in the data, so a next season's start is official.
    const next = g.next && parseT(g.next.start) > now
      ? `<div class="event"><b>Season ${esc(g.next.season)}</b> — starts ${fmtDay(g.next.start, g)}${where}</div>` : "";

    const title = g.name || (g.prefix ? `${g.prefix} ${g.season}` : `Season ${g.season}`);
    const name = opts.href ? `<a href="${esc(opts.href(g))}">${esc(title)}</a>` : esc(title);

    return `
    <article class="card" id="${esc(g.id)}" data-game="${esc(g.id)}" style="--accent:${esc(g.accent)}">
      <div class="top">
        <span class="tag">${esc(g.tag)}</span>
        <span class="badge ${status[0]}">${status[1]}</span>
      </div>
      <div class="title">
        <${h} class="heading">
          <span class="name">${name}</span>
          <span class="num">${esc(g.game)} · Season ${esc(g.season)}</span>
        </${h}>
        <div class="count"><b${end && end.est && now >= start && now < end.t ? ' class="est" title="Estimate, not announced"' : ""}>${big}</b><span>${sub}</span></div>
      </div>
      <div class="bar ${end && end.est ? "est" : ""}"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="dates">
        <span>${fmtDay(g.start, g)}</span>
        <span>${dayN}</span>
        <span>${endLabel}</span>
      </div>
      ${events}${next}
      ${g.note || g.link ? `<div class="note">${esc(g.note || "")} ${g.link ? `<a href="${esc(g.link)}" target="_blank" rel="noopener">news ↗</a>` : ""}</div>` : ""}
    </article>`;
  }

  // ---------- roadmap milestones (games with "milestones" instead of "seasons") ----------
  // A milestone has an official `start` (exact time or calendar date), or only a `window`
  // ({ label, from, to }) that is always shown as an estimate and never as a date.

  // Today's calendar date in US Pacific time, as "YYYY-MM-DD". Date-only strings are Pacific
  // calendar dates (research/BRIEF.md), so day counts and "Today" use Pacific in every reader's
  // browser; otherwise a reader in Tokyo would see a milestone as released while it is still the day in Pacific.
  const ymd = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Los_Angeles" });
  function today(now) {
    const p = Object.fromEntries(ymd.formatToParts(now).map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  }
  // Whole calendar days from today (Pacific) to a date-only string; negative once it has passed.
  const daysUntil = (s, now) => Math.round((parseT(s) - parseT(today(now))) / DAY);

  // "upcoming" | "today" (date-only start day, time unknown) | "live" (a date range in progress)
  // | "done" | "tba" (window only) | "late" (window only, and the window has passed).
  function milestoneState(m, now) {
    if (!m.start) return m.window && daysUntil(m.window.to, now) < 0 ? "late" : "tba";
    const until = isDateOnly(m.start) ? daysUntil(m.start, now) : null;
    if (until != null ? until > 0 : parseT(m.start) > now) return "upcoming";
    // On a date-only start day the start time is unknown, so don't claim it's live yet.
    if (until === 0) return "today";
    if (m.end && (isDateOnly(m.end) ? daysUntil(m.end, now) >= 0 : parseT(m.end) > now)) return "live";
    return "done";
  }

  // The first milestone that hasn't happened yet, or the last one.
  function nextMilestone(g, now) {
    return g.milestones.find(m => milestoneState(m, now) !== "done") || g.milestones[g.milestones.length - 1];
  }

  // When a milestone happens, as HTML: the date (or date range), or "~<window>" styled as an estimate.
  function milestoneWhen(m) {
    if (!m.start) return `<em title="Estimate: no date announced, only a roadmap window">~${esc(m.window.label)}</em>`;
    return fmtDay(m.start) + (m.end ? ` – ${fmtDay(m.end)}` : "");
  }

  // URL template -> href function. {id} is the game, {n} the season, {m} a milestone that has its own page.
  function hrefFrom(tpl) {
    return (g, m) => tpl.replace("{id}", g.id).replace("{n}", g.season).replace("{m}", m && m.page ? m.id : "").replace(/\/$/, "");
  }

  function milestoneCard(g, m, now, opts) {
    const h = opts.headingTag || "div";
    const i = g.milestones.indexOf(m);
    const state = milestoneState(m, now);
    // The latest dated milestone before this one: the bar runs from it to this one.
    const prev = g.milestones.slice(0, i).reverse().find(x => x.start);
    const after = g.milestones[i + 1];
    const est = !m.start;
    const dateOnly = m.start && isDateOnly(m.start);
    let status, big, sub, pct = 0;

    if (state === "upcoming") {
      status = ["upcoming", "Upcoming"];
      if (dateOnly) { const d = daysUntil(m.start, now); big = d; sub = d === 1 ? "day to go" : "days to go"; }
      else { big = span(parseT(m.start) - now); sub = "to go"; }
      if (prev) { const a = parseT(prev.start), b = parseT(m.start); pct = Math.max(0, Math.min(100, (now - a) / (b - a) * 100)); }
    } else if (state === "today") {
      status = ["live", "Today"]; big = "Today"; sub = "time not announced"; pct = 100;
    } else if (state === "live") {
      status = ["live", "Live"]; big = "Live"; sub = `until ${fmtDay(m.end)}`;
      const a = parseT(m.start), b = parseT(m.end); pct = Math.min(100, (now - a) / (b - a) * 100);
    } else if (state === "done") {
      const d = dateOnly ? -daysUntil(m.start, now) : Math.floor((now - parseT(m.start)) / DAY);
      status = ["ended", "Released"]; big = d; sub = d === 1 ? "day ago" : "days ago"; pct = 100;
    } else {
      status = state === "late" ? ["overdue", "Late?"] : ["upcoming", "No date"];
      big = "TBA"; sub = state === "late" ? "window has passed" : "no date announced";
      // Progress through the window, dashed: it's our reading of the window, not a date.
      const a = parseT(m.window.from), b = parseT(m.window.to) + DAY;
      pct = Math.max(0, Math.min(100, (now - a) / (b - a) * 100));
    }

    const href = opts.href ? opts.href(g, m) : null;
    const name = href ? `<a href="${esc(href)}">${esc(m.title)}</a>` : esc(m.title);
    const timeNote = dateOnly && (state === "upcoming" || state === "today")
      ? `<div class="note">${esc(g.publisher)} hasn't announced the time of day.</div>` : "";
    const then = after && state !== "done"
      ? `<div class="event"><b>Then</b> — ${esc(after.title)} · ${milestoneWhen(after)}</div>` : "";

    return `
    <article class="card" id="${esc(g.id)}" data-game="${esc(g.id)}" style="--accent:${esc(g.accent)}">
      <div class="top">
        <span class="tag">${esc(g.tag)}</span>
        <span class="badge ${status[0]}">${status[1]}</span>
      </div>
      <div class="title">
        <${h} class="heading">
          <span class="name">${name}</span>
          <span class="num">${esc(g.game)} · Roadmap</span>
        </${h}>
        <div class="count"><b${est ? ' class="est" title="No date announced"' : ""}>${big}</b><span>${sub}</span></div>
      </div>
      <div class="bar ${est ? "est" : ""}"><i style="width:${pct.toFixed(1)}%"></i></div>
      <div class="dates">
        <span>${prev && m.start ? `${esc(prev.title)} ${fmtDay(prev.start)}` : ""}</span>
        <span>${milestoneWhen(m)}</span>
      </div>
      ${timeNote}${then}
      ${g.link ? `<div class="note"><a href="${esc(g.link)}" target="_blank" rel="noopener">news ↗</a></div>` : ""}
    </article>`;
  }

  function renderCards(el, data, now, opts) {
    el.innerHTML = (data.games || []).map(g => card(g, now, opts)).join("");
  }

  window.Seasons = {
    DAY, fmtDate, fmtDateTime, fmtClock, isDateOnly, parseT, fmtT, fmtDay, lengthDays, dayNumber, ended, finishedDays, median, typicalDays,
    view, endOf, span, esc, hostOf, dataAge, card, renderCards,
    today, daysUntil, milestoneState, nextMilestone, milestoneWhen, hrefFrom,
  };
})();
