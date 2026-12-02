// Runs on every site page: keeps the pre-rendered countdown cards live and shows dates in the reader's zone.
(function () {
  const S = window.Seasons, data = window.SEASON_DATA;

  function render() {
    const now = Date.now();
    document.querySelectorAll("[data-cards]").forEach(el => {
      const ids = el.dataset.cards.split(","), tpl = el.dataset.href;
      const href = tpl ? S.hrefFrom(tpl) : null, milestone = el.dataset.milestone;
      const season = el.dataset.season ? Number(el.dataset.season) : undefined;
      el.innerHTML = data.games.filter(g => ids.includes(g.id)).map(g => S.card(g, now, { headingTag: "h2", href, milestone, season })).join("");
    });
    // The home page calendar, so "Today" and the day each event falls on follow the reader's zone.
    // Only replaced when it changes, so a focused link isn't destroyed every 30 seconds.
    document.querySelectorAll("[data-calendar]").forEach(el => {
      const html = S.calendar(data, now);
      if (el.calendarHtml !== html) { el.innerHTML = html; el.calendarHtml = html; }
    });
    // "It ends on <date>" becomes "It ended on <date>" once the official end has passed.
    document.querySelectorAll("[data-ends]").forEach(el => { el.textContent = S.ended({ end: el.dataset.ends }, now) ? "ended" : "ends"; });
    const checked = document.getElementById("checked");
    if (checked && S.dataAge(data, now) > 30) {
      checked.hidden = false;
      checked.textContent = `Data last checked ${S.fmtDay(data.verified)}. Some dates may be out of date.`;
    }
  }

  // Exact times were rendered in Pacific time at build; re-format them in the reader's zone.
  document.querySelectorAll("time[data-local]").forEach(t => { t.textContent = S.fmtDate.format(S.parseT(t.dateTime)); });

  render();
  setInterval(render, 30000);
})();
