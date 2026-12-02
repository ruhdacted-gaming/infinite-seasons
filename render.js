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
    const where = g.regional ? ` (${esc(g.regional)})` : "";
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

  // ---------- cross-game calendar (agenda list on the home page) ----------
  // Every season start and end and every dated roadmap item from today through the next CAL_DAYS days,
  // grouped by month and day. Only data the cards already use: a game's current and next season and its
  // milestones, so it works from the slim browser data too. Estimates keep "~" and orange and are never
  // grouped with confirmed dates on the same day. Roadmap items with only a window are listed under
  // "No date yet" with the window's own wording, never as a day.
  const CAL_DAYS = 183;
  const ymdIn = tz => new Intl.DateTimeFormat("en-US", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz });
  const ymdTZ = ymdIn(TZ);
  const fmtWeekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
  const fmtMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const fmtMonthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
  const toYmd = (f, t) => { const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };

  // The calendar day an event falls on, as "YYYY-MM-DD", following the same rules as the dates on the cards:
  // a date-only string is that day; a regional game's time is its Pacific day; any other time is the
  // day in the display zone (the reader's zone in a browser). `pacific` says which "today" to count from.
  function calDay(s, t, g) {
    if (s && isDateOnly(s)) return { key: s, pacific: true };
    if (g && g.regional) return { key: today(t), pacific: true };
    return { key: toYmd(ymdTZ, t), pacific: false };
  }

  function calEvents(data, now) {
    const out = [], undated = [];
    const add = (g, s, t, est, label, sub, href) => {
      const { key, pacific } = calDay(s, t, g);
      const rel = Math.round((parseT(key) - parseT(pacific ? today(now) : toYmd(ymdTZ, now))) / DAY);
      if (rel >= 0 && rel <= CAL_DAYS) out.push({ g, key, rel, est, label, sub, href, t });
    };
    for (const g of data.games || []) {
      if (g.milestones) {
        for (const m of g.milestones) {
          const href = `/${g.id}${m.page ? `/${m.id}` : ""}`;
          // A date range (a beta) gets a row for its start and one for its end.
          if (m.start) add(g, m.start, parseT(m.start), false, m.end ? `${m.title} starts` : m.title, "", href);
          if (m.start && m.end) add(g, m.end, parseT(m.end), false, `${m.title} ends`, "", href);
          else if (m.window) {
            const state = milestoneState(m, now);
            undated.push({ g, label: m.title, window: m.window.label, late: state === "late", href });
          }
        }
        continue;
      }
      const cur = view(g, now);
      const list = g.seasons;
      const i = list.findIndex(s => s.season === cur.season);
      // Only the current and next season: the browser's slim data has no more, so build and browser agree.
      const known = list.slice(i, i + 2);
      known.forEach((s, j) => {
        const v = view(g, now, s.season), href = `/${g.id}/season-${s.season}`;
        const next = known[j + 1];
        add(g, s.start, parseT(s.start), false, `Season ${s.season} starts`, s.name || "", href);
        const end = endOf(v);
        // The day string: the official end, or a date-only endEstimate, so its calendar day isn't shifted by zone.
        const endS = !end ? null : !end.est ? v.end : !v.end && v.endEstimate && isDateOnly(v.endEstimate) ? v.endEstimate : null;
        // Leave out an end the next season's start already implies: an official end at the very moment the next
        // season starts, or an estimated end on or after the day the next season is announced to start.
        const nextT = next && parseT(next.start);
        const implied = next && (end && !end.est ? !isDateOnly(v.end) && end.t === nextT
          : end && calDay(next.start, nextT, g).key <= calDay(endS, end.t, g).key);
        if (end && !implied) add(g, endS, end.t, end.est, `Season ${s.season} ends`, s.name || "", href);
      });
    }
    out.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : a.est - b.est || a.t - b.t);
    return { events: out, undated };
  }

  function calendar(data, now) {
    const { events, undated } = calEvents(data, now);
    const months = [];
    for (const e of events) {
      const mk = e.key.slice(0, 7);
      let m = months[months.length - 1];
      if (!m || m.key !== mk) months.push(m = { key: mk, days: [] });
      let d = m.days[m.days.length - 1];
      // Same day, same certainty and same "in N days" (date-only events count Pacific days, others the reader's).
      if (!d || d.key !== e.key || d.est !== e.est || d.rel !== e.rel) m.days.push(d = { key: e.key, est: e.est, rel: e.rel, events: [] });
      d.events.push(e);
    }
    const relText = (rel, est) => rel === 0 ? (est ? "~Today" : "Today") : rel === 1 ? (est ? "~Tomorrow" : "Tomorrow") : `in ${est ? "~" : ""}${rel} days`;
    // Second line: the season's name, and for a regional game which region's dates these are.
    const subOf = e => [e.sub, e.g.regional && `${e.g.regional} dates`].filter(Boolean).map(esc).join(" · ");
    const row = e => `
          <li class="cal-event${e.est ? " est" : ""}" style="--accent:${esc(e.g.accent)}">
            <a href="${esc(e.href)}"><span class="cal-tag">${esc(e.g.tag)}</span> <span class="cal-what">${esc(e.label)}${e.est ? `<span class="cal-est"> (estimate)</span>` : ""}</span></a>
            ${subOf(e) ? `<small>${subOf(e)}</small>` : ""}
          </li>`;
    const day = d => {
      const t = parseT(d.key);
      const date = d.est
        ? `<span class="cal-dow">${fmtMonthShort.format(t)}</span><b>~${new Date(t).getUTCDate()}</b>`
        : `<span class="cal-dow">${fmtWeekday.format(t)}</span><b>${new Date(t).getUTCDate()}</b>`;
      return `
      <li class="cal-day${d.est ? " est" : ""}${d.rel === 0 ? " today" : ""}">
        <time class="cal-date" datetime="${d.key}"${d.est ? ' title="Estimate, not announced"' : ""}>${date}</time>
        <ul class="cal-events">${d.events.map(row).join("")}
        </ul>
        <span class="cal-rel">${relText(d.rel, d.est)}</span>
      </li>`;
    };
    const dated = months.map(m => `
    <h3 class="cal-month">${fmtMonth.format(parseT(m.key + "-01"))}</h3>
    <ol class="cal-days">${m.days.map(day).join("")}
    </ol>`).join("");
    const tba = undated.length ? `
    <h3 class="cal-month">No date yet</h3>
    <ul class="cal-tba">${undated.map(u => `
      <li class="cal-event est" style="--accent:${esc(u.g.accent)}">
        <a href="${esc(u.href)}"><span class="cal-tag">${esc(u.g.tag)}</span> <span class="cal-what">${esc(u.label)}</span></a>
        <small><em title="Estimate: no date announced, only a roadmap window">~${esc(u.window)}</em>${u.late ? ", window has passed" : ""}</small>
      </li>`).join("")}
    </ul>` : "";
    return dated || tba ? dated + tba : `<p class="cal-empty">No dates announced or estimated for the next six months.</p>`;
  }

  function renderCards(el, data, now, opts) {
    el.innerHTML = (data.games || []).map(g => card(g, now, opts)).join("");
  }

  window.Seasons = {
    DAY, fmtDate, fmtDateTime, fmtClock, isDateOnly, parseT, fmtT, fmtDay, lengthDays, dayNumber, ended, finishedDays, median, typicalDays,
    view, endOf, span, esc, hostOf, dataAge, card, renderCards,
    today, daysUntil, milestoneState, nextMilestone, milestoneWhen, hrefFrom, calEvents, calendar,
  };
})();
