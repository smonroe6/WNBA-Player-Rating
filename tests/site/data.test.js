const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const { parseCSV, typeRows } = require("../../assets/site.js");
const D = require("../../assets/data.js");
const { mapLegacy } = require("../../assets/legacy.js");

const TEAM_SEASONS = fs.readdirSync('data/Metrics').filter((f) => /^\d{4}TeamMetrics\.csv$/.test(f)).map((f) => +f.slice(0, 4)).sort();
const load = (p) => typeRows(parseCSV(fs.readFileSync(p, "utf8"))).rows;
const namesFrom = (text) => D.namesById(typeRows(parseCSV(text)));
const NAMES = namesFrom(fs.readFileSync("data/PlayerNames.csv", "utf8"));   // the file the pipeline keeps

test("median handles odd, even and empty lists", () => {
  assert.strictEqual(D.median([3, 1, 2]), 2);
  assert.strictEqual(D.median([4, 1, 2, 3]), 2.5);
  assert.strictEqual(D.median([]), 0);
});

test("team games ignore TOT rows and use each team's busiest player", () => {
  const rows = [
    { Team: "AAA", G: 10 }, { Team: "AAA", G: 8 },
    { Team: "BBB", G: 9 }, { Team: "TOT", G: 30 }, { Team: "CCC", G: 0 }
  ];
  assert.deepStrictEqual(D.teamGames(rows), { AAA: 10, BBB: 9 });
});

test("league games is the median across teams, so a postponement does not matter", () => {
  const rows = [{ Team: "A", G: 44 }, { Team: "B", G: 44 }, { Team: "C", G: 43 }];
  assert.strictEqual(D.leagueGames(rows), 44);
});

test("minimum minutes is 7 per team game, scaled by share", () => {
  const rows = [{ Team: "A", G: 44 }, { Team: "B", G: 44 }];
  assert.strictEqual(D.minMinutes(rows), 308);
  assert.strictEqual(D.minMinutes(rows, 0.5), 154);
  assert.strictEqual(D.minMinutes(rows, 0), 0);
});

test("early season: threshold grows with games and is 0 before any game", () => {
  assert.strictEqual(D.minMinutes([{ Team: "A", G: 3 }, { Team: "B", G: 3 }]), 21);
  assert.strictEqual(D.minMinutes([]), 0);
  assert.strictEqual(D.minMinutes([{ Team: "A", G: 0 }]), 0);
});

test("2026 data: 308 minutes, 152 qualify, Wilson leads, small samples excluded", () => {
  const rows = D.joinSeason(load("data/Metrics/2026Metrics.csv"), load("data/Cleaned/2026Data.csv"));
  assert.strictEqual(rows.length, 238);
  assert.strictEqual(D.leagueGames(rows), 44);
  const min = D.minMinutes(rows);
  assert.strictEqual(min, 308);
  assert.strictEqual(rows.filter((r) => r.MP >= min).length, 152);
  const top = D.topBy(rows, "WNBAPER", 10, min);
  assert.strictEqual(top.length, 10);
  assert.strictEqual(top[0].Player, "A'ja Wilson");
  assert.ok(top.every((r) => r.MP >= 308));
  assert.ok(!top.some((r) => r.Player === "Kalani Brown"));
  assert.ok(top.every((r, i) => i === 0 || top[i - 1].WNBAPER >= r.WNBAPER));
});

test("every player in the season metrics file has totals to join", () => {
  const rows = D.joinSeason(load("data/Metrics/2026Metrics.csv"), load("data/Cleaned/2026Data.csv"));
  assert.deepStrictEqual(rows.filter((r) => !r.MP).map((r) => r.Player), []);
});

test("team names: full name, multiple teams, unknown code", () => {
  assert.strictEqual(D.teamName("NYL"), "New York Liberty");
  assert.strictEqual(D.teamName("TOT"), "Multiple teams");
  assert.strictEqual(D.teamName("XXX"), "XXX");
  assert.strictEqual(D.TEAMS.length, 15);
});

test("every team code in the 2026 file is a known team or TOT", () => {
  const codes = new Set(load("data/Cleaned/2026Data.csv").map((r) => r.Team));
  const known = new Set(D.TEAMS.map((t) => t.code).concat("TOT"));
  assert.deepStrictEqual([...codes].filter((c) => !known.has(c)), []);
});

test("position letters become words", () => {
  assert.strictEqual(D.posName("G"), "Guard");
  assert.strictEqual(D.posName("F-C"), "Forward-Center");
  assert.strictEqual(D.posName("C-F"), "Center-Forward");
  assert.strictEqual(D.posName(""), "");
  assert.strictEqual(D.posName("X"), "X");
});

const rows2026 = () => D.joinSeason(load("data/Metrics/2026Metrics.csv"), load("data/Cleaned/2026Data.csv"));

test("per-game numbers are totals divided by games, and 0 when no games", () => {
  const w = rows2026().find((r) => r.Player === "A'ja Wilson");
  assert.strictEqual(w.G, 41);
  assert.ok(Math.abs(w.PPG - 1073 / 41) < 1e-9);
  assert.ok(Math.abs(w.MPG - 1311 / 41) < 1e-9);
  const z = D.joinSeason([{ PlayerID: "x", WNBAPER: 1 }], [{ PlayerID: "x", Team: "A", G: 0, MP: 0 }])[0];
  assert.strictEqual(z.Team, "A");
  assert.strictEqual(z.PPG, 0);
});

test("search ignores case and accents and matches part of a name", () => {
  const rows = [{ Player: "Dorka Juhász", Team: "CON", MP: 500 }, { Player: "Kelsey Mitchell", Team: "IND", MP: 500 }];
  assert.deepStrictEqual(D.filterRows(rows, { query: "juhasz" }).map((r) => r.Player), ["Dorka Juhász"]);
  assert.deepStrictEqual(D.filterRows(rows, { query: "MITCH" }).map((r) => r.Player), ["Kelsey Mitchell"]);
  assert.strictEqual(D.filterRows(rows, { query: "zzz" }).length, 0);
  assert.strictEqual(D.filterRows(rows, { query: "  " }).length, 2);
});

test("filters combine: team, minutes and search", () => {
  const rows = rows2026();
  const min = D.minMinutes(rows);
  assert.strictEqual(D.filterRows(rows, {}).length, 238);
  assert.strictEqual(D.filterRows(rows, { minMP: min }).length, 152);
  assert.strictEqual(D.filterRows(rows, { minMP: D.minMinutes(rows, 0.5) }).length, rows.filter((r) => r.MP >= 154).length);
  const lva = D.filterRows(rows, { team: "LVA" });
  assert.ok(lva.length > 5 && lva.every((r) => r.Team === "LVA"));
  const lvaQ = D.filterRows(rows, { team: "LVA", minMP: min });
  assert.ok(lvaQ.length < lva.length && lvaQ.every((r) => r.MP >= min));
  assert.deepStrictEqual(D.filterRows(rows, { team: "LVA", minMP: min, query: "wilson" }).map((r) => r.Player), ["A'ja Wilson"]);
  const tot = D.filterRows(rows, { team: "TOT" });
  assert.ok(tot.length > 0 && tot.every((r) => r.Team === "TOT"));
});

test("sorting: numbers high to low, words A to Z, ties by name, original untouched", () => {
  const rows = [{ Player: "B", Team: "LVA", G: 5, X: 2 }, { Player: "A", Team: "ATL", G: 5, X: 2 }, { Player: "C", Team: "IND", G: 9, X: 1 }];
  assert.deepStrictEqual(D.sortRows(rows, "G", "desc").map((r) => r.Player), ["C", "A", "B"]);
  assert.deepStrictEqual(D.sortRows(rows, "G", "asc").map((r) => r.Player), ["A", "B", "C"]);
  assert.deepStrictEqual(D.sortRows(rows, "Team", "asc").map((r) => r.Team), ["ATL", "IND", "LVA"]);
  assert.deepStrictEqual(D.sortRows(rows, "Player", "desc").map((r) => r.Player), ["C", "B", "A"]);
  assert.deepStrictEqual(rows.map((r) => r.Player), ["B", "A", "C"]);
  assert.strictEqual(D.defaultDir("Player"), "asc");
  assert.strictEqual(D.defaultDir("WNBAPER"), "desc");
});

test("default 2026 view: sorted by WNBA PER, Wilson first, 152 rows", () => {
  const rows = rows2026();
  const v = D.sortRows(D.filterRows(rows, { minMP: D.minMinutes(rows) }), "WNBAPER", "desc");
  assert.strictEqual(v.length, 152);
  assert.strictEqual(v[0].Player, "A'ja Wilson");
  assert.ok(v.every((r, i) => i === 0 || v[i - 1].WNBAPER >= r.WNBAPER));
});

test("all four seasons have data that joins and yields a sensible minimum", () => {
  for (const y of TEAM_SEASONS) {
    const rows = D.joinSeason(load(`data/Metrics/${y}Metrics.csv`), load(`data/Cleaned/${y}Data.csv`));
    assert.ok(rows.length > 100, y + " rows");
    const names = new Set(load(`data/Cleaned/${y}Data.csv`).map((r) => r.Player));
    assert.deepStrictEqual(rows.filter((r) => !names.has(r.Player)).map((r) => r.Player), [], y + " unjoined");
    const min = D.minMinutes(rows);
    assert.ok(min > 150 && min < 330, y + " min " + min);
    assert.ok(D.filterRows(rows, { minMP: min }).length > 80, y + " qualified");
  }
});

test("players with no rating (zero minutes) sort last in both directions", () => {
  const rows = [{ Player: "A", WNBAPER: "" }, { Player: "B", WNBAPER: 5 }, { Player: "C", WNBAPER: 9 }];
  assert.deepStrictEqual(D.sortRows(rows, "WNBAPER", "desc").map((r) => r.Player), ["C", "B", "A"]);
  assert.deepStrictEqual(D.sortRows(rows, "WNBAPER", "asc").map((r) => r.Player), ["B", "C", "A"]);
});

// ---- Phase 4: player and team page helpers ----

const season = (y) => D.joinSeason(load(`data/Metrics/${y}Metrics.csv`), load(`data/Cleaned/${y}Data.csv`));

test("league stats and rank use only qualified players", () => {
  const rows = [
    { Player: "A", MP: 400, WNBAPER: 30 }, { Player: "B", MP: 400, WNBAPER: 20 },
    { Player: "C", MP: 400, WNBAPER: 20 }, { Player: "D", MP: 10, WNBAPER: 99 }, { Player: "E", MP: 400, WNBAPER: "" }
  ];
  const s = D.leagueStats(rows, "WNBAPER", 300);
  assert.deepStrictEqual([s.n, s.max, Math.round(s.avg * 100) / 100], [3, 30, 23.33]);
  assert.strictEqual(D.rankOf(rows, rows[0], "WNBAPER", 300), 1);
  assert.strictEqual(D.rankOf(rows, rows[1], "WNBAPER", 300), 2);
  assert.strictEqual(D.rankOf(rows, rows[2], "WNBAPER", 300), 2, "ties share a rank");
  assert.strictEqual(D.rankOf(rows, rows[3], "WNBAPER", 300), null, "under the minimum is not ranked");
  assert.strictEqual(D.rankOf(rows, rows[4], "WNBAPER", 300), null, "no rating is not ranked");
  assert.deepStrictEqual(D.leagueStats([], "WNBAPER", 300), { avg: null, max: null, n: 0 });
});

test("A'ja Wilson appears in all four seasons with the expected WNBA PER", () => {
  const expected = { 2023: 34.974, 2024: 38.599, 2025: 35.918, 2026: 37.237 };
  for (const y of Object.keys(expected)) {
    const rows = season(y);
    const w = D.findById(rows, "wilsoa01w");
    assert.ok(w, `Wilson missing in ${y}`);
    assert.ok(Math.abs(w.WNBAPER - expected[y]) < 0.01, `${y}: ${w.WNBAPER}`);
    assert.strictEqual(w.Team, "LVA");
  }
  assert.strictEqual(D.rankOf(season(2026), D.findById(season(2026), "wilsoa01w"), "WNBAPER", 308), 1);
});

test("names match ignoring case and accents but not other letters", () => {
  const ix = index([{ season: 2026, rows: [row("n", "Nneka Ogwumike"), row("m", "Núria Martínez")] }]);
  const ids = (n) => D.idsByName(ix, n).map((e) => e.id);
  assert.deepStrictEqual(ids("NNEKA OGWUMIKE"), ["n"]);
  assert.deepStrictEqual(ids("nuria martinez"), ["m"]);
  assert.deepStrictEqual(ids("Nneka"), []);
});

test("every current team code loads a non-empty 2026 roster; bad codes are rejected", () => {
  const rows = season(2026);
  for (const t of D.TEAMS) {
    assert.ok(D.teamByCode(t.code.toLowerCase()), t.code);
    const roster = rows.filter((r) => r.Team === t.code);
    assert.ok(roster.length >= 8, `${t.code} roster has ${roster.length}`);
  }
  for (const bad of ["", "XXX", "TOT", null, undefined, "LVAA"]) assert.strictEqual(D.teamByCode(bad), null);
});

test("initials use first and last name and survive odd input", () => {
  assert.strictEqual(D.initials("A'ja Wilson"), "AW");
  assert.strictEqual(D.initials("Monique Akoa Makani"), "MM");
  assert.strictEqual(D.initials("Cher"), "C");
  assert.strictEqual(D.initials(""), "?");
});

// ---- Independent review fixes ----
test("cleanSeason accepts whole years in range and rejects decimals, text, and out-of-range values", () => {
  assert.strictEqual(D.cleanSeason("2025", 2026, 2026), 2025);
  assert.strictEqual(D.cleanSeason(2023, 2026, 0), 2023);
  for (const bad of ["2025.5", "abc", "", null, undefined, "1999", "2027", "-2025", "2025e0x", NaN])
    assert.strictEqual(D.cleanSeason(bad, 2026, 2026), 2026, String(bad));
});

test("hasKey ignores inherited names so ?sort=constructor is not a column", () => {
  const cols = { Player: 1, WNBAPER: 1 };
  assert.ok(D.hasKey(cols, "Player"));
  for (const k of ["__proto__", "constructor", "toString", "hasOwnProperty", "nope", null, undefined])
    assert.strictEqual(D.hasKey(cols, k), false, String(k));
});

/* ---------- per-team rows (traded players on each team's roster) ---------- */

const loadStints = (y) => D.joinStints(load(`data/Metrics/${y}TeamMetrics.csv`), load(`data/Cleaned/${y}TeamData.csv`));
const loadLeague = (y) => D.joinSeason(load(`data/Metrics/${y}Metrics.csv`), load(`data/Cleaned/${y}Data.csv`));

test("Bonner is on the 2026 Phoenix roster with 37 games and 1,021 minutes, marked partial", () => {
  const min = D.minMinutes(loadLeague(2026), 1);
  const phx = D.rosterRows(loadStints(2026), "PHO", min, "WNBAPER", "desc");
  const b = phx.find((r) => r.Player === "DeWanna Bonner");
  assert.ok(b, "Bonner missing from Phoenix roster");
  assert.strictEqual(b.G, 37);
  assert.strictEqual(b.MP, 1021);
  assert.strictEqual(b.Partial, true);
  assert.ok(b.MP >= min, "her Phoenix minutes qualify for the roster ranking");
});

test("the minimum-minutes rule uses minutes with that team", () => {
  const min = D.minMinutes(loadLeague(2026), 1);            // 308
  const atl = D.rosterRows(loadStints(2026), "ATL", min, "WNBAPER", "desc");
  const idx = atl.findIndex((r) => r.Player === "DeWanna Bonner");
  assert.ok(idx >= 0);
  assert.strictEqual(atl[idx].MP, 104);                      // 104 < 308 although her season total is 1,125
  assert.ok(atl.slice(idx + 1).every((r) => r.MP < min), "only muted rows after her");
  assert.ok(atl.slice(0, idx).some((r) => r.MP >= min));
});

test("roster rows use stats earned with that team, not the season total", () => {
  const stints = loadStints(2026), league = loadLeague(2026);
  const total = league.find((r) => r.Player === "DeWanna Bonner");
  const pho = stints.find((r) => r.Player === "DeWanna Bonner" && r.Team === "PHO");
  assert.strictEqual(total.Team, "TOT");
  assert.ok(pho.PTS < total.PTS && pho.MP < total.MP);
  assert.notStrictEqual(pho.WNBAPER, total.WNBAPER);
});

for (const y of TEAM_SEASONS) {
  test(`${y}: league rankings still count each player once, using TOT`, () => {
    const league = loadLeague(y);
    assert.strictEqual(new Set(league.map((r) => r.PlayerID)).size, league.length);
    assert.ok(league.some((r) => r.Team === "TOT"));
    const stints = loadStints(y);
    // team rows never replace the league view: same threshold either way
    assert.strictEqual(D.leagueGames(stints), D.leagueGames(league));
    assert.strictEqual(D.minMinutes(stints, 1), D.minMinutes(league, 1));
  });

  test(`${y}: every traded player has a roster row for each team, adding up to TOT`, () => {
    const league = loadLeague(y), stints = loadStints(y);
    const traded = league.filter((r) => r.Team === "TOT");
    assert.ok(traded.length > 0);
    traded.forEach((t) => {
      const mine = stints.filter((r) => r.PlayerID === t.PlayerID);
      assert.ok(mine.length >= 2, t.Player + " should have 2+ team rows");
      assert.ok(mine.every((r) => r.Partial === true && r.Team !== "TOT"));
      assert.strictEqual(mine.reduce((a, r) => a + r.G, 0), t.G, t.Player + " games");
      assert.strictEqual(mine.reduce((a, r) => a + r.MP, 0), t.MP, t.Player + " minutes");
      assert.strictEqual(mine.reduce((a, r) => a + r.PTS, 0), t.PTS, t.Player + " points");
    });
  });

  test(`${y}: single-team players look the same in team rows and league rows, and are not partial`, () => {
    const league = loadLeague(y), stints = loadStints(y);
    const byId = {}; stints.forEach((r) => { (byId[r.PlayerID] = byId[r.PlayerID] || []).push(r); });
    league.filter((r) => r.Team !== "TOT").forEach((l) => {
      const s = byId[l.PlayerID];
      assert.strictEqual(s.length, 1, l.Player);
      assert.strictEqual(s[0].Partial, false);
      ["Team", "G", "MP", "PTS", "WNBAPER", "WinScore"].forEach((k) => assert.strictEqual(s[0][k], l[k], l.Player + " " + k));
    });
  });
}

test("rosterRows lists qualified players by the chosen sort, then muted rows", () => {
  const rows = [
    { Player: "A", Team: "X", MP: 400, WNBAPER: 10 }, { Player: "B", Team: "X", MP: 50, WNBAPER: 40 },
    { Player: "C", Team: "X", MP: 500, WNBAPER: 20 }, { Player: "D", Team: "Y", MP: 900, WNBAPER: 99 }
  ];
  assert.deepStrictEqual(D.rosterRows(rows, "X", 300, "WNBAPER", "desc").map((r) => r.Player), ["C", "A", "B"]);
  assert.deepStrictEqual(D.rosterRows(rows, "X", 300, "WNBAPER", "asc").map((r) => r.Player), ["A", "C", "B"]);
  assert.deepStrictEqual(D.rosterRows(rows, "Z", 300, "WNBAPER", "desc"), []);
});

test("joinStints keys on player and team so a traded player's rows do not collide", () => {
  const metrics = [{ PlayerID: "p", Team: "A", WNBAPER: 1 }, { PlayerID: "p", Team: "B", WNBAPER: 2 }];
  const stints = [{ PlayerID: "p", Team: "A", G: 3, MP: 30, Partial: 1 }, { PlayerID: "p", Team: "B", G: 7, MP: 70, Partial: 1 }];
  const out = D.joinStints(metrics, stints);
  assert.deepStrictEqual(out.map((r) => [r.Team, r.G, r.MP, r.Partial]), [["A", 3, 30, true], ["B", 7, 70, true]]);
});

test("joinStints: a missing stint is a 0-minute row, Partial must be exactly 1, keys include the team", () => {
  const metrics = [
    { PlayerID: "a", Team: "XXX", WNBAPER: 10 }, { PlayerID: "a", Team: "YYY", WNBAPER: 12 },
    { PlayerID: "b", Team: "XXX", WNBAPER: 5 }
  ];
  const stints = [
    { PlayerID: "a", Team: "XXX", G: 10, MP: 100, Partial: 1 }, { PlayerID: "a", Team: "YYY", G: 20, MP: 400, Partial: 1 },
    { PlayerID: "b", Team: "XXX", G: 3, MP: 30, Partial: "1" }
  ];
  const r = D.joinStints(metrics, stints);
  assert.strictEqual(r[0].MP, 100); assert.strictEqual(r[1].MP, 400);   // same player, two teams: no collision
  assert.strictEqual(r[2].Partial, false);                               // only the number 1 counts
  const none = D.joinStints([{ PlayerID: "c", Team: "XXX" }], []);
  assert.strictEqual(none[0].MP, 0); assert.strictEqual(none[0].G, 0); assert.strictEqual(none[0].Partial, false);
});

// Issue #16: the source site has spelled some names with accents in one season and without in another.
// The data check for that is gone: players are told apart by PlayerID (tests/test_encoding.py).
test("a player is found in every season under either spelling", () => {
  const ix = index(allSeasons());
  for (const q of ["Luisa Geiselsoder", "Luisa Geiselsöder"]) {
    const { id } = D.resolvePlayer(ix, "", q);
    assert.strictEqual(id, "geiselu01w", q);
    for (const y of [2025, 2026]) assert.ok(D.findById(season(y), id), `${q} in ${y}`);
  }
});

/* ---------- player IDs (#48) ---------- */

const row = (id, name, extra) => Object.assign({ PlayerID: id, Player: name, Team: "IND", MP: 400, WNBAPER: 10 }, extra || {});
// Two players called Sam Lee, and one player (kim01) spelled two ways.
const FAKE = [
  { season: 2025, rows: [row("leesa01w", "Sam Lee"), row("leesa02w", "Sam Lee", { Team: "LVA" }), row("kim01", "Jo Kím", { Team: "SEA" })] },
  { season: 2026, rows: [row("leesa01w", "Sam Lee"), row("kim01", "Joanna Kim", { Team: "TOT" })] }
];
const index = (seasons) => D.playerIndex(seasons || FAKE);
const allSeasons = () => TEAM_SEASONS.map((y) => ({ season: y, rows: season(y) }));

test("joins use the ID, so two same-named players keep their own totals", () => {
  const metrics = [{ PlayerID: "a", Player: "Sam Lee" }, { PlayerID: "b", Player: "Sam Lee" }];
  const totals = [{ PlayerID: "a", Player: "Sam Lee", Team: "IND", G: 2, MP: 20 }, { PlayerID: "b", Player: "Sam Lee", Team: "LVA", G: 5, MP: 90 }];
  assert.deepStrictEqual(D.joinSeason(metrics, totals).map((r) => [r.Team, r.G, r.MP]), [["IND", 2, 20], ["LVA", 5, 90]]);
  const stints = totals.map((t) => Object.assign({}, t, { Team: "TOR", Partial: 1 }));
  const out = D.joinStints(metrics.map((m) => Object.assign({ Team: "TOR" }, m)), stints);
  assert.deepStrictEqual(out.map((r) => [r.G, r.MP]), [[2, 20], [5, 90]]);
});

test("the player index has one entry per ID, with the newest name and team", () => {
  const ix = index(FAKE.slice().reverse());   // order of the input does not matter
  assert.deepStrictEqual(ix.map((e) => e.id).sort(), ["kim01", "leesa01w", "leesa02w"]);
  const kim = ix.find((e) => e.id === "kim01");
  assert.deepStrictEqual(kim, { id: "kim01", name: "Joanna Kim", names: ["Jo Kím", "Joanna Kim"], seasons: [2025, 2026], team: "TOT" });
});

test("findById and idsByName", () => {
  assert.strictEqual(D.findById(FAKE[0].rows, "leesa02w").Team, "LVA");
  assert.strictEqual(D.findById(FAKE[0].rows, "Sam Lee"), null);
  assert.strictEqual(D.findById(FAKE[0].rows, ""), null);
  const ids = (n) => D.idsByName(index(), n).map((e) => e.id);
  assert.deepStrictEqual(ids("SAM LEE"), ["leesa01w", "leesa02w"]);
  assert.deepStrictEqual(ids("jo kim"), ["kim01"], "an earlier spelling, without accents");
  assert.deepStrictEqual(ids("joanna kim"), ["kim01"]);
  for (const n of ["Sam", "", undefined, null]) assert.deepStrictEqual(ids(n), [], String(n));
});

test("resolvePlayer: a valid id wins, then the name; a shared name gives choices", () => {
  const ix = index();
  assert.deepStrictEqual(D.resolvePlayer(ix, "kim01", "Sam Lee"), { id: "kim01" });
  assert.deepStrictEqual(D.resolvePlayer(ix, "nobody", "Jo Kim"), { id: "kim01" });
  assert.deepStrictEqual(D.resolvePlayer(ix, "", "Joanna Kim"), { id: "kim01" });
  assert.deepStrictEqual(D.resolvePlayer(ix, "nobody", "Sam Lee").choices.map((e) => e.id), ["leesa01w", "leesa02w"]);
  assert.deepStrictEqual(D.resolvePlayer(ix, "leesa02w", "Sam Lee"), { id: "leesa02w" });
  for (const [id, name] of [["", ""], [undefined, undefined], ["nobody", ""], ["__proto__", "constructor"], ["KIM01", "nobody"]])
    assert.deepStrictEqual(D.resolvePlayer(ix, id, name), {}, id + " / " + name);
});

test("suggestPlayers: one entry per ID, a note only when a name is shared", () => {
  const got = D.suggestPlayers(index(), "sam", 8);
  assert.deepStrictEqual(got, [
    { id: "leesa01w", name: "Sam Lee", note: "Indiana Fever · 2025, 2026" },
    { id: "leesa02w", name: "Sam Lee", note: "Las Vegas Aces · 2025" }
  ]);
  assert.deepStrictEqual(D.suggestPlayers(index(), "kim", 8), [{ id: "kim01", name: "Joanna Kim", note: "" }]);
  assert.deepStrictEqual(D.suggestPlayers(index(), "jo k", 8).map((s) => s.name), ["Joanna Kim"], "found by the earlier spelling, shown with the newest");
  assert.strictEqual(D.suggestPlayers(index(), "sam", 1).length, 1);
  for (const q of ["", "zzz", undefined]) assert.deepStrictEqual(D.suggestPlayers(index(), q, 8), []);
});

test("suggestPlayers shows shortest names first and is safe with object-key names", () => {
  const one = (names) => index([{ season: 2026, rows: names.map((n, i) => row("id" + i, n)) }]);
  const names = (ix, q, n) => D.suggestPlayers(ix, q, n).map((s) => s.name);
  const ix = one(["Kelsey Plum", "Kelsey Mitchell", "Kel", "Aliyah Boston"]);
  assert.deepStrictEqual(names(ix, "kels", 8), ["Kelsey Plum", "Kelsey Mitchell"]);
  assert.deepStrictEqual(names(ix, "kel", 2), ["Kel", "Kelsey Plum"]);
  assert.deepStrictEqual(names(one(["__proto__", "constructor"]), "_", 8), ["__proto__"]);
  assert.strictEqual(names(index([{ season: 2026, rows: [row("constructor", "A"), row("__proto__", "B")] }]), "a", 8).length, 1);
});

test("same name, team and seasons: the notes still tell the two apart", () => {
  const ix = index([{ season: 2026, rows: [row("leesa01w", "Sam Lee"), row("leesa02w", "Sam Lee")] }]);
  const notes = D.suggestPlayers(ix, "sam", 8).map((s) => s.note);
  assert.strictEqual(new Set(notes).size, 2);
  assert.match(notes[0], /leesa01w/);
});

test("playerHref links by ID, with the season when given", () => {
  assert.strictEqual(D.playerHref("wilsoa01w"), "player.html?id=wilsoa01w");
  assert.strictEqual(D.playerHref("wilsoa01w", 2025), "player.html?id=wilsoa01w&season=2025");
  assert.strictEqual(D.playerHref('a"&b'), "player.html?id=a%22%26b");
});

test("sorting breaks a tie between two same-named players by ID", () => {
  const rows = [{ Player: "S", PlayerID: "b", G: 1 }, { Player: "S", PlayerID: "a", G: 1 }];
  for (const dir of ["asc", "desc"]) assert.deepStrictEqual(D.sortRows(rows, "G", dir).map((r) => r.PlayerID), ["a", "b"]);
});

// Old ?name= links with names that are in no data file any more (see docs/plans/player-names.md).
const OLD = {
  "Megan Gustafson": "gustame01w", "Nia Coffey": "coffeni01w", "Eliška Hamzová": "hamzoel01w",
  "Kadidja Diaby": "diabyka01w", "Monique Akoa-Makani": "akoamo01w", "Raquel Carrera Quintana": "carrera01w"
};
const linkName = (query) => new URLSearchParams(mapLegacy("/WNBA-Player-Rating/visuals/player.html", query).split("?")[1]).get("name");
const fullIndex = () => D.playerIndex(allSeasons(), NAMES);
// These run on the live data, which the pipeline changes by itself. A name may come to be shared
// (the chooser is then right), so ask only that the player is among those the name leads to.
const leadsTo = (ix, name, id) => {
  const got = D.resolvePlayer(ix, "", name);
  return got.id === id || (got.choices || []).some((e) => e.id === id);
};
const garble = (n) => Buffer.from(n, "utf8").toString("latin1");

test("old names still resolve, direct or redirected from the earlier site", () => {
  const ix = fullIndex();
  for (const [old, id] of Object.entries(OLD)) {
    assert.ok(leadsTo(ix, old, id), old);
    assert.ok(leadsTo(ix, linkName("?name=" + encodeURIComponent(old)), id), old + " redirected");
    assert.ok((NAMES[id] || []).includes(old), old + " is in PlayerNames.csv");
  }
});

test("every old name is for a player in the data", () => {
  const ix = fullIndex();
  for (const id of Object.values(OLD)) assert.ok(ix.some((e) => e.id === id), id);
});

test("garbled names from the files of 18-19 Dec 2026 still resolve", () => {
  const ix = fullIndex();
  for (const name of ["Dorka Juhász", "Jovana Nogić", "Eliška Joklová", "Luisa Geiselsöder", ...Object.keys(OLD)]) {
    const want = D.resolvePlayer(ix, "", name);
    assert.ok(want.id || want.choices, name);
    assert.deepStrictEqual(D.resolvePlayer(ix, "", linkName("?name=" + encodeURIComponent(garble(name)))), want, garble(name));
  }
  assert.deepStrictEqual(D.resolvePlayer(ix, "", "Ã nobody"), {});
});

test("every current name resolves to its own player", () => {
  const ix = fullIndex();
  for (const e of ix) assert.ok(leadsTo(ix, e.name, e.id), e.name);
});

test("table search finds a player by an old name too", () => {
  const found = (rows, query) => D.filterRows(rows, { query, names: NAMES }).map((r) => r.PlayerID);
  for (const [q, id] of [["Megan Gustafson", "gustame01w"], ["gustafson", "gustame01w"], ["hamzova", "hamzoel01w"]])
    assert.ok(found(season(2026), q).includes(id), q);
  assert.ok(found(season(2023), "DiLeo").includes("gustame01w"));
});

/* ---------- recorded names (#56) ---------- */

test("a season holding the old name is searched by the new one, and the reverse", () => {
  const names = namesFrom("PlayerID,Name\nx,Ann Old\nx,Ann New\n");
  const found = (rowName, query) => D.filterRows([row("x", rowName), row("y", "Bo Same")], { query, names }).map((r) => r.PlayerID);
  assert.deepStrictEqual(found("Ann Old", "ann new"), ["x"]);
  assert.deepStrictEqual(found("Ann New", "ann old"), ["x"]);
  assert.deepStrictEqual(found("Ann Old", "ann old"), ["x"]);
});

test("search and links still work with no recorded names", () => {
  const rows = [row("x", "Ann New")];
  for (const names of [undefined, {}]) {
    assert.deepStrictEqual(D.filterRows(rows, { query: "new", names }).length, 1);
    assert.deepStrictEqual(D.filterRows(rows, { query: "old", names }).length, 0);
    assert.deepStrictEqual(D.resolvePlayer(D.playerIndex([{ season: 2026, rows }], names), "", "Ann New"), { id: "x" });
  }
});

test("an old name that now belongs to someone else gives the chooser", () => {
  const ix = D.playerIndex([{ season: 2026, rows: [row("a", "Sam Ray"), row("b", "Sam Lee")] }],
    namesFrom("PlayerID,Name\na,Sam Lee\na,Sam Ray\n"));
  const got = D.resolvePlayer(ix, "", "Sam Lee");
  assert.deepStrictEqual(got.choices.map((e) => e.id), ["a", "b"]);
  assert.strictEqual(got.name, "Sam Lee");
  assert.deepStrictEqual(D.resolvePlayer(ix, "", "Sam Ray"), { id: "a" });
});

test("recorded names are grouped by ID, with commas, quotes, digits and odd IDs kept as text", () => {
  const names = namesFrom('PlayerID,Name\n__proto__,Ann\n__proto__,"Lee, Ann ""Ace"""\n007,23\n');
  assert.deepStrictEqual(names["__proto__"], ["Ann", 'Lee, Ann "Ace"']);
  assert.deepStrictEqual(names["007"], ["23"]);
  assert.strictEqual(names.constructor, undefined);
  assert.deepStrictEqual(Object.keys(namesFrom("PlayerID,Name\n")), []);
});

test("a names file that is not one is an error", () => {
  for (const bad of ["", "<!DOCTYPE html><p>oops</p>", "Player,ID\nAnn,x\n", "PlayerID,Name\nx\n", "PlayerID,Name\n,Ann\n"])
    assert.throws(() => namesFrom(bad), /PlayerNames\.csv/, JSON.stringify(bad));
});

test("a names file the pipeline would call damaged is an error, not a partial read", () => {
  const damaged = {
    "unquoted comma": "PlayerID,Name\nx,Lee, Ann\n",
    "unclosed quote": 'PlayerID,Name\nx,"Ann\ny,Bo\n',
    "text after a closing quote": 'PlayerID,Name\nx,"Ann" Lee\n',
    "extra column": "PlayerID,Name,Note\nx,Ann,kept\n",
    "columns swapped": "Name,PlayerID\nAnn,x\n",
    "short row": "PlayerID,Name\nx\ny,Bo\n",
    "only a Hall of Fame marker": "PlayerID,Name\nx,*\n",
    "not UTF-8": "PlayerID,Name\nx,Jos\uFFFD\n"
  };
  for (const [why, text] of Object.entries(damaged)) assert.throws(() => namesFrom(text), /PlayerNames\.csv is damaged/, why);
});

test("a sound names file may have a byte order mark, CRLF, blank lines and no final newline", () => {
  const names = namesFrom('\uFEFFPlayerID,Name\r\nx,"Lee, Ann"\r\n\r\nx,Ann "Ace" Lee');
  assert.deepStrictEqual(Object.keys(names), ["x"]);
  assert.strictEqual(names.x[0], "Lee, Ann");
  assert.deepStrictEqual(names.x, ["Lee, Ann", 'Ann "Ace" Lee']);   // a quote inside a field is just a character
});

test("a Hall of Fame marker added by hand is not part of the spelling", () => {
  const names = namesFrom("PlayerID,Name\nx,Ann Old *\n");
  assert.deepStrictEqual(names.x, ["Ann Old"]);
});

test("a missing names file means no extra spellings; any other failure is passed on", async () => {
  const failing = (message) => () => Promise.reject(new Error(message));
  const asked = [];
  const ok = await D.fetchNames((path) => { asked.push(path); return Promise.resolve(parseCSV("PlayerID,Name\nx,Ann\n")); });
  assert.deepStrictEqual([asked, ok.x], [["data/PlayerNames.csv"], ["Ann"]]);
  assert.deepStrictEqual(Object.keys(await D.fetchNames(failing("Could not load data/PlayerNames.csv (HTTP 404)"))), []);
  for (const message of ["Could not load data/PlayerNames.csv (HTTP 500)", "Failed to fetch"])
    await assert.rejects(D.fetchNames(failing(message)), { message });
  await assert.rejects(D.fetchNames(() => Promise.resolve(parseCSV(""))), /PlayerNames\.csv/);
});

test("a row without a player ID is an error, not a silent wrong join", () => {
  const good = { PlayerID: "a", Player: "A", Team: "X" };
  for (const bad of [{ Player: "B", Team: "X" }, { PlayerID: "", Player: "B", Team: "X" }]) {
    for (const join of [D.joinSeason, D.joinStints]) {
      assert.throws(() => join([bad], [good]), /player ID/);
      assert.throws(() => join([good], [bad]), /player ID/);
    }
  }
});

test("choices carry the spelling that matched, even from a garbled link", () => {
  const ix = index([
    { season: 2025, rows: [row("a", "Jo Núñez"), row("b", "Jo Núñez")] },
    { season: 2026, rows: [row("a", "Jo Smith")] }
  ]);
  assert.strictEqual(D.resolvePlayer(ix, "", "jo nunez").name, "Jo Núñez");
  assert.strictEqual(D.resolvePlayer(ix, "", Buffer.from("Jo Núñez", "utf8").toString("latin1")).name, "Jo Núñez");
});
