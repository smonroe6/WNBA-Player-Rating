const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const { parseCSV, typeRows } = require("../../assets/site.js");
const D = require("../../assets/data.js");

const TEAM_SEASONS = fs.readdirSync('data/Metrics').filter((f) => /^\d{4}TeamMetrics\.csv$/.test(f)).map((f) => +f.slice(0, 4)).sort();
const load = (p) => typeRows(parseCSV(fs.readFileSync(p, "utf8"))).rows;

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
  const z = D.joinSeason([{ Player: "X", WNBAPER: 1 }], [{ Player: "X", Team: "A", G: 0, MP: 0 }])[0];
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
    const w = D.findPlayer(rows, "a'ja wilson");
    assert.ok(w, `Wilson missing in ${y}`);
    assert.ok(Math.abs(w.WNBAPER - expected[y]) < 0.01, `${y}: ${w.WNBAPER}`);
    assert.strictEqual(w.Team, "LVA");
  }
  assert.strictEqual(D.rankOf(season(2026), D.findPlayer(season(2026), "A'ja Wilson"), "WNBAPER", 308), 1);
});

test("findPlayer ignores case and accents but not other letters; unknown names give null", () => {
  const rows = [{ Player: "Nneka Ogwumike" }, { Player: "Dominique Malonga" }, { Player: "Núria Martínez" }];
  assert.strictEqual(D.findPlayer(rows, "NNEKA OGWUMIKE").Player, "Nneka Ogwumike");
  assert.strictEqual(D.findPlayer(rows, "nuria martinez").Player, "Núria Martínez");
  assert.strictEqual(D.findPlayer(rows, "Nneka"), null);
  assert.strictEqual(D.findPlayer(rows, ""), null);
  assert.strictEqual(D.findPlayer(rows, undefined), null);
});

test("suggestNames matches parts of names, shortest first, and respects the limit", () => {
  const names = ["Kelsey Plum", "Kelsey Mitchell", "Kel", "Aliyah Boston"];
  assert.deepStrictEqual(D.suggestNames(names, "kels", 8), ["Kelsey Plum", "Kelsey Mitchell"]);
  assert.deepStrictEqual(D.suggestNames(names, "kel", 2), ["Kel", "Kelsey Plum"]);
  assert.deepStrictEqual(D.suggestNames(names, "", 8), []);
  assert.deepStrictEqual(D.suggestNames(names, "zzz", 8), []);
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
    assert.strictEqual(new Set(league.map((r) => r.Player)).size, league.length);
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
      const mine = stints.filter((r) => r.Player === t.Player);
      assert.ok(mine.length >= 2, t.Player + " should have 2+ team rows");
      assert.ok(mine.every((r) => r.Partial === true && r.Team !== "TOT"));
      assert.strictEqual(mine.reduce((a, r) => a + r.G, 0), t.G, t.Player + " games");
      assert.strictEqual(mine.reduce((a, r) => a + r.MP, 0), t.MP, t.Player + " minutes");
      assert.strictEqual(mine.reduce((a, r) => a + r.PTS, 0), t.PTS, t.Player + " points");
    });
  });

  test(`${y}: single-team players look the same in team rows and league rows, and are not partial`, () => {
    const league = loadLeague(y), stints = loadStints(y);
    const byName = {}; stints.forEach((r) => { (byName[r.Player] = byName[r.Player] || []).push(r); });
    league.filter((r) => r.Team !== "TOT").forEach((l) => {
      const s = byName[l.Player];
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
  const metrics = [{ Player: "P", Team: "A", WNBAPER: 1 }, { Player: "P", Team: "B", WNBAPER: 2 }];
  const stints = [{ Player: "P", Team: "A", G: 3, MP: 30, Partial: 1 }, { Player: "P", Team: "B", G: 7, MP: 70, Partial: 1 }];
  const out = D.joinStints(metrics, stints);
  assert.deepStrictEqual(out.map((r) => [r.Team, r.G, r.MP, r.Partial]), [["A", 3, 30, true], ["B", 7, 70, true]]);
});

test("joinStints: a missing stint is a 0-minute row, Partial must be exactly 1, keys include the team", () => {
  const metrics = [
    { Player: "A", Team: "XXX", WNBAPER: 10 }, { Player: "A", Team: "YYY", WNBAPER: 12 },
    { Player: "B", Team: "XXX", WNBAPER: 5 }
  ];
  const stints = [
    { Player: "A", Team: "XXX", G: 10, MP: 100, Partial: 1 }, { Player: "A", Team: "YYY", G: 20, MP: 400, Partial: 1 },
    { Player: "B", Team: "XXX", G: 3, MP: 30, Partial: "1" }
  ];
  const r = D.joinStints(metrics, stints);
  assert.strictEqual(r[0].MP, 100); assert.strictEqual(r[1].MP, 400);   // same player, two teams: no collision
  assert.strictEqual(r[2].Partial, false);                               // only the number 1 counts
  const none = D.joinStints([{ Player: "C", Team: "XXX" }], []);
  assert.strictEqual(none[0].MP, 0); assert.strictEqual(none[0].G, 0); assert.strictEqual(none[0].Partial, false);
});

// Issue #16: the source site spells some names with accents in one season and without in another.
const seasonFiles = () => fs.readdirSync("data/Metrics").filter((f) => /^\d{4}Metrics\.csv$/.test(f)).sort();
const KNOWN_ACCENT_DRIFT = [];   // the source now spells "Geiselsöder" the same way in 2025 and 2026 (#46)

test("names that differ only by accents across seasons are all on the known list", () => {
  const spellings = {};
  const files = [...seasonFiles().map((f) => "data/Metrics/" + f), "data/Metrics/AllPlayersMetrics.csv",
    ...fs.readdirSync("data/Metrics").filter((f) => /^\d{4}TeamMetrics\.csv$/.test(f)).map((f) => "data/Metrics/" + f)];
  for (const f of files) for (const r of load(f)) (spellings[D.norm(r.Player)] ||= new Set()).add(r.Player);
  const drift = Object.keys(spellings).filter((k) => spellings[k].size > 1).sort();
  assert.deepStrictEqual(drift, KNOWN_ACCENT_DRIFT, "new accent-only name drift: add it to the list or fix the data");
});

test("a player is found in every season under either spelling", () => {
  const by = (y) => load(`data/Metrics/${y}Metrics.csv`);
  for (const q of ["Luisa Geiselsoder", "Luisa Geiselsöder"])
    for (const y of [2025, 2026]) assert.ok(D.findPlayer(by(y), q), `${q} in ${y}`);
});

test("suggestNames lists accent-variant spellings once, preferring the accented one", () => {
  assert.deepStrictEqual(D.suggestNames(["Luisa Geiselsoder", "Luisa Geiselsöder", "Kia Nurse"], "geisel", 8), ["Luisa Geiselsöder"]);
  assert.deepStrictEqual(D.suggestNames(["Luisa Geiselsöder", "Luisa Geiselsoder"], "geisel", 8), ["Luisa Geiselsöder"]);
});

test("suggestNames is safe for names that look like object keys", () => {
  assert.deepStrictEqual(D.suggestNames(["__proto__", "constructor"], "_", 8), ["__proto__"]);
  assert.deepStrictEqual(D.suggestNames(["constructor", "Constructor"], "constr", 8).length, 1);
});
