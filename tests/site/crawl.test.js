// Run with: node --test tests/site/*.test.js
const test = require("node:test");
const assert = require("node:assert");
const { crawl, linkFollower, parseWorkers } = require("./crawl.js");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A fake site: each page lists its links and how long it takes to "load".
const fakeVisit = (site) => async (rel) => { await sleep(site[rel].ms || 0); return { rel, links: site[rel].links || [] }; };
const run = (site, seed, workers, visit) => crawl({ seed, workers, visit: visit || fakeVisit(site), linksFrom: (r) => r.links });

test("results and discovered pages keep queue order when a later page finishes first", async () => {
  const site = { a: { ms: 30, links: ["c"] }, b: { ms: 0, links: ["d"] }, c: {}, d: {} };
  for (const workers of [[1], [1, 2], [1, 2, 3, 4]]) {
    const out = await run(site, ["a", "b"], workers);
    assert.deepStrictEqual(out.map((r) => r.rel), ["a", "b", "c", "d"], workers.length + " workers");
  }
});

test("each page is visited once, even if listed or linked twice", async () => {
  const site = { a: { links: ["b", "b", "a"] }, b: { links: ["a"] } };
  const seen = [];
  await run(site, ["a", "a"], [1, 2], async (rel) => { seen.push(rel); return fakeVisit(site)(rel); });
  assert.deepStrictEqual(seen, ["a", "b"]);
});

test("runs at most one visit per worker at a time, and uses them all", async () => {
  const busy = new Set(); let most = 0;
  await run({}, ["a", "b", "c", "d", "e", "f"], ["x", "y", "z"], async (rel, w) => {
    assert.ok(!busy.has(w), w + " was given two pages at once");
    busy.add(w); most = Math.max(most, busy.size); await sleep(5); busy.delete(w);
    return { links: [] };
  });
  assert.strictEqual(most, 3);
});

test("a visit that throws rejects the run, after the other visits finish, and starts no more", async () => {
  const started = [], finished = [];
  await assert.rejects(run({}, ["bad", "slow", "never"], [1, 2], async (rel) => {
    started.push(rel);
    if (rel === "bad") throw new Error("boom");
    await sleep(20); finished.push(rel); return { links: [] };
  }), /boom/);
  assert.deepStrictEqual(started.sort(), ["bad", "slow"]);
  assert.deepStrictEqual(finished, ["slow"]);
});

test("an empty queue resolves", async () => {
  assert.deepStrictEqual(await run({}, [], [1, 2]), []);
});

const BASE = "http://127.0.0.1:5000/";

test("follows internal links only, and records R write-ups as skipped", () => {
  const f = linkFollower({ base: BASE });
  const got = f.follow(["team.html?team=LVA", "https://example.com/x", "mailto:a@b.c", "#top", "R/NBAVsWNBA.html", BASE + "players.html", "//other.test/y"], "index.html");
  assert.deepStrictEqual(got, ["team.html?team=LVA", "players.html"]);
  assert.deepStrictEqual([...f.skipped], ["R/NBAVsWNBA.html"]);
});

test("follows only the first 25 player links, counting repeats", () => {
  const f = linkFollower({ base: BASE });
  const links = Array.from({ length: 30 }, (_, i) => "player.html?name=p" + i);
  assert.strictEqual(f.follow(links.slice(0, 20), "a.html").length, 20);
  assert.strictEqual(f.follow(links.slice(0, 20), "b.html").length, 5);
  assert.deepStrictEqual(f.follow(links.slice(25), "c.html"), []);
});

test("the player-page limit covers links by ID as well as by name", () => {
  const f = linkFollower({ base: BASE, maxPlayerLinks: 2 });
  assert.deepStrictEqual(f.follow(["player.html?id=a01w", "player.html?name=b", "player.html?id=c01w&season=2025", "team.html"], "a.html"),
    ["player.html?id=a01w", "player.html?name=b", "team.html"]);
});

test("follows nothing when only the listed pages are wanted, but still records skips", () => {
  const f = linkFollower({ base: BASE, listedOnly: true });
  assert.deepStrictEqual(f.follow(["players.html", "R/x.html"], "index.html"), []);
  assert.deepStrictEqual([...f.skipped], ["R/x.html"]);
});

test("worker count defaults to 4, or fewer on a small machine", () => {
  assert.strictEqual(parseWorkers([], 10), 4);
  assert.strictEqual(parseWorkers([], 2), 2);
  assert.strictEqual(parseWorkers(["--chrome", "/x"], 1), 1);
  assert.strictEqual(parseWorkers(["--workers", "8"], 2), 8);
  assert.strictEqual(parseWorkers(["--workers", "1"], 10), 1);
});

test("worker count rejects anything but a positive whole number", () => {
  for (const argv of [["--workers"], ["--workers", "0"], ["--workers", "-1"], ["--workers", "two"], ["--workers", "1.5"], ["--workers", ""], ["--workers", "--chrome"], ["--workers=4"]]) {
    assert.throws(() => parseWorkers(argv, 8), /--workers needs a whole number/, argv.join(" "));
  }
});

test("worker count has an upper limit", () => {
  assert.strictEqual(parseWorkers(["--workers", "64"], 8), 64);
  for (const v of ["65", "99999999999"]) assert.throws(() => parseWorkers(["--workers", v], 8), /from 1 to 64/, v);
});
