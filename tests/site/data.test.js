const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const { parseCSV, typeRows } = require("../../assets/site.js");
const D = require("../../assets/data.js");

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
