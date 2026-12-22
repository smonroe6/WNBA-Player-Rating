const test = require("node:test");
const assert = require("node:assert");
const { EventEmitter } = require("node:events");
const { startBrowsers, killBrowser } = require("./browsers.js");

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

test("a second Ctrl-C during startup still waits for the launches, so none are missed", async () => {
  const { proc, all } = setup();
  all[0].start(); await tick();
  proc.emit("SIGINT"); proc.emit("SIGINT");
  await tick();
  assert.deepStrictEqual(proc.codes, []);
  all[1].start(); all[2].start(); await tick();
  assert.strictEqual(proc.codes[0], 130);
  assert.deepStrictEqual(all.map((x) => x.b.killed), [true, true, true]);
});

test("a second Ctrl-C does not wait for browsers that are slow to close", async () => {
  const { proc, all } = setup();
  all.forEach((x) => { x.b.close = () => new Promise(() => {}); x.start(); });
  await tick();
  proc.emit("SIGINT"); await tick();
  assert.deepStrictEqual(proc.codes, []);
  proc.emit("SIGINT"); await tick();
  assert.deepStrictEqual(proc.codes, [130]);
  assert.ok(all.every((x) => x.b.killed));
});

for (const [signal, code] of [["SIGTERM", 143], ["SIGHUP", 129]]) {
  test(signal + " closes every browser and exits " + code, async () => {
    const { proc, all } = setup();
    all.forEach((x) => x.start()); await tick();
    proc.emit(signal); await tick();
    assert.ok(all.every((x) => x.b.closed));
    assert.deepStrictEqual(proc.codes, [code]);
  });
}

test("kills the process group of a running browser only", () => {
  const sent = [];
  const browser = (state) => ({ process: () => ({ pid: 123, exitCode: null, signalCode: null, kill: () => sent.push("child"), ...state }) });
  const send = (pid, sig) => sent.push([pid, sig]);
  killBrowser(browser({ exitCode: 0 }), send, "darwin");
  killBrowser(browser({ signalCode: "SIGKILL" }), send, "darwin");
  assert.deepStrictEqual(sent, []);
  killBrowser(browser({}), send, "darwin");
  killBrowser(browser({}), send, "win32");
  assert.deepStrictEqual(sent, [[-123, "SIGKILL"], "child"]);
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
