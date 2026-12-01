// Card and estimate rendering (render.js) for the cases that are easy to get wrong:
// date-only official ends, regional games, and a season's own page before it starts.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function load(tz) {
  const window = { SEASONS_TZ: tz };
  new Function("window", readFileSync("render.js", "utf8"))(window);
  return window.Seasons;
}
const text = html => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const width = html => Number(html.match(/width:([\d.]+)%/)[1]);
const at = iso => Date.parse(iso);

// Seasons start region by region; Season 2 has an official end date with no time; Season 3 is announced.
const game = {
  id: "g", game: "Game", tag: "G", publisher: "Dev", accent: "#fff", prefix: "Game Season", typicalDays: 90, regional: "Americas",
  seasons: [
    { season: 1, start: "2026-07-01T00:00:00Z", end: "2026-10-01T00:00:00Z" },
    { season: 2, name: "Two", start: "2026-10-03T00:00:00Z", end: "2026-12-13" },
    { season: 3, name: "Three", start: "2026-12-19T01:00:00Z", end: null },
  ],
};

test("date-only end: counts calendar days in Pacific time, never hours", () => {
  const S = load("Asia/Seoul");
  assert.match(text(S.card(game, at("2026-12-12T20:00:00Z"))), /Live .* 1 day left \(Americas\)/);
  // 4 AM Pacific on the last day is noon UTC, where a naive countdown would hit zero.
  const lastDay = S.card(game, at("2026-12-13T12:00:00Z"));
  assert.match(text(lastDay), /Live .* Last day Dec 13 \(Americas\), time not announced/);
  assert.ok(width(lastDay) < 100, "bar is not full while the last day is running");
  // The last minute of Dec 13 in Pacific time. "Day N" stops at the season's length (72 days).
  const lastMinute = text(S.card(game, at("2026-12-14T07:59:00Z")));
  assert.match(lastMinute, /Live .* Last day .* Day 72 Dec 13, 2026/);
  assert.equal(S.lengthDays(game.seasons[1]), 72);
  assert.match(text(S.card(game, at("2026-12-12T23:59:00Z"))), /Day 71 /);
});

test("date-only end: after the day has passed, shows the announced date and a full bar", () => {
  const S = load("Asia/Seoul");
  const after = S.card(game, at("2026-12-14T08:00:00Z"));
  assert.match(text(after), /Ended .* 1 day since Dec 13 \(Americas\)/);
  assert.equal(width(after), 100);
  assert.match(text(S.card(game, at("2026-12-16T20:00:00Z"))), /3 days since Dec 13 \(Americas\) Oct 2, 2026 Dec 13, 2026/);
});

test("date-only end: progress grows by calendar day", () => {
  const S = load();
  const a = width(S.card(game, at("2026-11-01T20:00:00Z"))), b = width(S.card(game, at("2026-11-02T20:00:00Z")));
  assert.ok(a > 0 && b > a && b < 100);
});

test("regional game: every reader sees the region's calendar date, and countdowns name the region", () => {
  for (const tz of ["Asia/Seoul", "Europe/Berlin", "America/Los_Angeles"]) {
    const S = load(tz);
    const card = text(S.card(game, at("2026-12-01T00:00:00Z")));
    assert.match(card, /Season 3 — starts Dec 18, 2026 \(Americas\)/, tz);
    assert.match(card, /Oct 2, 2026/, tz);
    assert.equal(S.fmtDay("2026-12-19T01:00:00Z", game), "Dec 18, 2026", tz);
  }
  // Without `regional`, an exact time is shown in the reader's zone.
  assert.equal(load("Asia/Seoul").fmtDay("2026-12-19T01:00:00Z", { ...game, regional: undefined }), "Dec 19, 2026");
});

test("a season's own page before it starts: the card counts down to that season", () => {
  const S = load("America/Los_Angeles");
  const now = at("2026-12-01T01:00:00Z");
  const pinned = text(S.card(game, now, { season: 3 }));
  assert.match(pinned, /Upcoming Three Game · Season 3 18d 0h until start \(Americas\)/);
  assert.match(text(S.card(game, now)), /Two Game · Season 2/);
  // The start is official, so the countdown isn't styled as an estimate; the estimated end still is.
  const html = S.card(game, now, { season: 3 });
  assert.doesNotMatch(html, /<b class="est"/);
  assert.match(html, /<em title="Estimate, not announced">~/);
  // A running season with an estimated end keeps the estimate styling on its countdown.
  assert.match(S.card(game, at("2026-12-20T00:00:00Z")), /<b class="est" title="Estimate, not announced">~/);
  // Once it has started, the pinned card and the current card are the same.
  const later = at("2026-12-20T00:00:00Z");
  assert.equal(S.card(game, later, { season: 3 }), S.card(game, later));
  // A season the data doesn't have falls back to the current one.
  assert.equal(S.card(game, now, { season: 9 }), S.card(game, now));
});

test("typical length: a missing `now` means now, and a future official end isn't counted as finished", () => {
  const S = load();
  const g = { typicalDays: 50, seasons: [
    { season: 1, start: "2020-01-01T00:00:00Z", end: "2020-04-01T00:00:00Z" },
    { season: 2, start: "2020-04-01T00:00:00Z", end: "2020-07-10T00:00:00Z" },
    { season: 3, start: "2020-07-10T00:00:00Z", end: "2020-10-08" },
    { season: 4, start: "2020-10-09T00:00:00Z", end: "2999-01-01T00:00:00Z" },
  ] };
  assert.equal(S.typicalDays(g), 91);
  assert.equal(S.typicalDays(g), S.typicalDays(g, Date.now()));
  assert.equal(S.typicalDays(g, at("2020-08-01T00:00:00Z")), 50);
});
test("calendar: confirmed and estimated dates, regional days, and roadmap windows never become dates", () => {
  const roadmap = { id: "r", game: "Roadmap", tag: "R", publisher: "Dev", accent: "#0ff", milestones: [
    { id: "raids", title: "Raids", start: "2026-12-09", page: true },
    { id: "later", title: "Later", start: null, window: { label: "Winter 2026–27", from: "2026-12-01", to: "2027-02-28" }, page: true },
  ] };
  const est = { id: "e", game: "Est", tag: "E", publisher: "Dev", accent: "#f0f", typicalDays: 60, seasons: [
    { season: 7, start: "2026-11-01T17:00:00Z", end: null, endEstimate: "2026-12-05T17:00:00Z" },
    { season: 8, start: "2026-12-05T17:00:00Z", end: null },
  ] };
  const data = { games: [game, roadmap, est] };
  const now = at("2026-12-01T20:00:00Z");
  for (const tz of ["Asia/Seoul", "America/Los_Angeles"]) {
    const S = load(tz);
    const { events, undated } = S.calEvents(data, now);
    const find = (id, label) => events.find(e => e.g.id === id && e.label === label);
    // Date-only end and regional start: the announced calendar day in every zone.
    assert.equal(find("g", "Season 2 ends").key, "2026-12-13", tz);
    assert.equal(find("g", "Season 3 starts").key, "2026-12-18", tz);
    assert.equal(find("g", "Season 2 ends").est, false);
    // Season 3's end is start + typical length: an estimate.
    assert.equal(find("g", "Season 3 ends").est, true);
    assert.equal(find("r", "Raids").key, "2026-12-09");
    assert.equal(find("r", "Raids").href, "/r/raids");
    // An estimated end on the day the next season starts is folded into the start row.
    assert.equal(find("e", "Season 7 ends"), undefined);
    assert.ok(find("e", "Season 8 starts"));
    // A window is listed as undated, with its own wording.
    assert.deepEqual(undated.map(u => u.window), ["Winter 2026–27"]);
    assert.ok(!events.some(e => e.label === "Later"));
    // Seasons already started are not listed; everything is within range and sorted.
    assert.ok(!find("g", "Season 2 starts"));
    assert.deepEqual(events.map(e => e.key), [...events.map(e => e.key)].sort());
    const html = S.calendar(data, now);
    assert.match(html, /<li class="cal-day est">[\s\S]*?<b>~\d+<\/b>[\s\S]*?\(estimate\)/);
    assert.match(html, /<em title="Estimate: no date announced, only a roadmap window">~Winter 2026–27<\/em>/);
    assert.doesNotMatch(html, /datetime="2026-12-01"[^>]*>[\s\S]{0,80}Later/);
  }
});

test("calendar: official ends before a same-day start are kept; ranges get an end row; mixed day counts aren't grouped", () => {
  const S = load("Asia/Tokyo");
  const g = { id: "x", game: "X", tag: "X", publisher: "Dev", accent: "#fff", typicalDays: 60, seasons: [
    { season: 1, start: "2026-11-01T00:00:00Z", end: "2026-12-09T00:00:00Z" },
    { season: 2, start: "2026-12-09T08:00:00Z", end: null },
  ] };
  const r = { id: "r", game: "R", tag: "R", publisher: "Dev", accent: "#0ff", milestones: [
    { id: "beta", title: "Beta", start: "2026-12-01", end: "2026-12-12" },
    { id: "raids", title: "Raids", start: "2026-12-09", page: true },
  ] };
  // 16:30 UTC Dec 8: already Dec 9 in Tokyo, still Dec 8 in Pacific.
  const now = at("2026-12-08T16:30:00Z");
  const { events } = S.calEvents({ games: [g, r] }, now);
  const labels = events.map(e => `${e.key} ${e.label} ${e.rel}`);
  assert.ok(labels.includes("2026-12-09 Season 1 ends 0"), labels.join("|"));
  assert.ok(labels.includes("2026-12-09 Season 2 starts 0"));
  assert.ok(labels.includes("2026-12-09 Raids 1"));
  assert.ok(labels.includes("2026-12-12 Beta ends 4"));
  const html = text(S.calendar({ games: [g, r] }, now));
  assert.match(html, /Season 2 starts Today .* Raids Tomorrow/);
  // An official end at the same moment the next season starts is folded into the start.
  const same = { ...g, seasons: [g.seasons[0], { ...g.seasons[1], start: "2026-12-09T00:00:00Z" }] };
  assert.ok(!S.calEvents({ games: [same] }, now).events.some(e => e.label === "Season 1 ends"));
});
