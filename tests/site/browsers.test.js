const test = require("node:test");
const assert = require("node:assert");
const { EventEmitter } = require("node:events");
const { startBrowsers } = require("./browsers.js");

const tick = () => new Promise((r) => setTimeout(r, 5));
// Stands in for Node's `process`: records the exit code and runs "exit" listeners, without exiting.
function fakeProc() {
  const p = new EventEmitter();
  p.codes = [];
  p.exit = (code) => { p.codes.push(code); if (p.codes.length === 1) p.emit("exit", code); };
  return p;
}
// Stands in for puppeteer.launch: each browser starts when the test says so.
function fakeLauncher() {
  const all = [];
  const launch = () => new Promise((resolve, reject) => {
    const b = { closed: false, killed: false, close: async () => { b.closed = true; } };
    all.push({ b, start: () => resolve(b), fail: (e) => reject(e) });
  });
  return { all, launch };
}
const setup = (count = 3) => {
  const proc = fakeProc(), l = fakeLauncher(), errors = [];
  const pool = startBrowsers({ count, launch: l.launch, kill: (b) => { b.killed = true; }, proc, log: (e) => errors.push(e) });
  pool.ready.catch(() => {});
  return { proc, pool, errors, all: l.all };
};

test("gives back every browser once all have started, and closes them", async () => {
  const { pool, all } = setup();
  all.forEach((x) => x.start());
  assert.strictEqual((await pool.ready).length, 3);
  await pool.close();
  assert.ok(all.every((x) => x.b.closed));
});

test("a failed launch rejects only after the rest have started, so they can be closed", async () => {
  const { pool, all } = setup();
  all[0].fail(new Error("no chrome"));
  let settled = false; pool.ready.catch(() => { settled = true; });
  await tick();
  assert.strictEqual(settled, false);
  all[1].start(); all[2].start();
  await assert.rejects(pool.ready, /no chrome/);
  await pool.close();
  assert.ok(all[1].b.closed && all[2].b.closed);
});

test("any exit kills every browser that has started", async () => {
  const { proc, all } = setup();
  all[0].start(); all[1].start(); await tick();
  proc.exit(1);
  assert.deepStrictEqual(all.map((x) => x.b.killed), [true, true, false]);
});

test("Ctrl-C during startup waits for the launches, closes them all and exits 130", async () => {
  const { proc, pool, all } = setup();
  all[0].start(); await tick();
  proc.emit("SIGINT");
  await tick();
  assert.deepStrictEqual(proc.codes, []);
  assert.strictEqual(pool.stopping(), true);
  all[1].start(); all[2].start(); await tick();
  assert.ok(all.every((x) => x.b.closed));
  assert.deepStrictEqual(proc.codes, [130]);
});

test("a second Ctrl-C does not wait", async () => {
  const { proc, all } = setup();
  all[0].start(); await tick();
  proc.emit("SIGINT"); proc.emit("SIGINT");
  assert.deepStrictEqual(proc.codes, [130]);
  assert.strictEqual(all[0].b.killed, true);
});

test("an uncaught crash is reported, closes the browsers and exits 2", async () => {
  const { proc, errors, all } = setup();
  all.forEach((x) => x.start()); await tick();
  const boom = new Error("boom");
  proc.emit("uncaughtException", boom);
  await tick();
  assert.deepStrictEqual(errors, [boom]);
  assert.ok(all.every((x) => x.b.closed));
  assert.deepStrictEqual(proc.codes, [2]);
});
