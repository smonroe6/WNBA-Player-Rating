const test = require("node:test");
const assert = require("node:assert");
const { mapLegacy, basePath } = require("../../assets/legacy.js");
const D = require("../../assets/data.js");

const P = "/WNBA-Player-Rating/";

test("old season pages map to the players table for that season", () => {
  for (const y of [2023, 2024, 2025, 2026])
    assert.strictEqual(mapLegacy(`${P}visuals/League/${y}Metrics.html`, ""), `players.html?season=${y}`);
  assert.strictEqual(mapLegacy(`${P}visuals/League/LeagueNav.html`, ""), "players.html");
});

test("every old team page maps to a real team page; Portland's old code PDX becomes POR", () => {
  const old = ["ATL","CHI","CON","DAL","GSV","IND","LAS","LVA","MIN","NYL","PDX","PHO","SEA","TOR","WAS"];
  for (const c of old) {
    const to = mapLegacy(`${P}visuals/CurrentSeason/${c}.html`, "");
    const code = new URLSearchParams(to.split("?")[1]).get("team");
    assert.ok(D.teamByCode(code), `${c} -> ${to}`);
  }
  assert.strictEqual(mapLegacy(`${P}visuals/CurrentSeason/PDX.html`, ""), "team.html?team=POR");
  assert.strictEqual(mapLegacy(`${P}visuals/CurrentSeason/TOT.html`, ""), "players.html?team=TOT");
  assert.strictEqual(mapLegacy(`${P}visuals/CurrentSeason/CurrentSeasonNav.html`, ""), "team.html");
});

test("old player and nav pages map; names survive encoding", () => {
  assert.strictEqual(mapLegacy(`${P}visuals/player.html`, "?name=A'ja%20Wilson"), "player.html?name=A'ja%20Wilson");
  assert.strictEqual(mapLegacy(`${P}visuals/player.html`, "?name=Núria+Martínez"), "player.html?name=N%C3%BAria%20Mart%C3%ADnez");
  assert.strictEqual(mapLegacy(`${P}visuals/player.html`, ""), "players.html");
  assert.strictEqual(mapLegacy(`${P}visuals/MetricsNav.html`, ""), "index.html");
});

test("unknown paths are not redirected, and the base path works on Pages and locally", () => {
  for (const p of [`${P}nope.html`, `${P}visuals/x/../y`, "/", "", undefined])
    assert.strictEqual(mapLegacy(p, ""), null, String(p));
  assert.strictEqual(mapLegacy(`${P}visuals/CurrentSeason/lva.html`, ""), null);
  assert.strictEqual(basePath("/WNBA-Player-Rating/visuals/x.html"), P);
  assert.strictEqual(basePath("/visuals/x.html"), "/");
});

test("a season outside the data still maps; the players page falls back to the latest season", () => {
  assert.strictEqual(mapLegacy(`${P}visuals/League/1999Metrics.html`, ""), "players.html?season=1999");
});

test("old addresses also work without the .html ending", () => {
  assert.strictEqual(mapLegacy(`${P}visuals/League/2024Metrics`, ""), "players.html?season=2024");
  assert.strictEqual(mapLegacy(`${P}visuals/CurrentSeason/LVA`, ""), "team.html?team=LVA");
  assert.strictEqual(mapLegacy(`${P}visuals/player`, "?name=Kelsey%20Plum"), "player.html?name=Kelsey%20Plum");
  assert.strictEqual(mapLegacy(`${P}visuals/MetricsNav`, ""), "index.html");
  assert.strictEqual(mapLegacy(`${P}visuals/League/LeagueNav`, ""), "players.html");
});
