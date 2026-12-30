// Run with: node --test tests/site/
const test = require("node:test");
const assert = require("node:assert");
const { parseCSV, typeRows, formatUpdated } = require("../../assets/site.js");

test("parses a simple file", () => {
  const r = parseCSV("Player,Pos,WNBAPER\nA'ja Wilson,C,37.237\nKelsey Mitchell,G,27.351\n");
  assert.deepStrictEqual(r.headers, ["Player", "Pos", "WNBAPER"]);
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[0].Player, "A'ja Wilson");
});

test("handles quoted fields with commas, doubled quotes and newlines", () => {
  const r = parseCSV('Player,Note\n"Smith, Jr.","said ""hi"""\n"Two\nLines",x\n');
  assert.strictEqual(r.rows[0].Player, "Smith, Jr.");
  assert.strictEqual(r.rows[0].Note, 'said "hi"');
  assert.strictEqual(r.rows[1].Player, "Two\nLines");
  assert.strictEqual(r.rows.length, 2);
});

test("strips a BOM and handles CRLF and a missing final newline", () => {
  const r = parseCSV("\uFEFFPlayer,G\r\nA,1\r\nB,2");
  assert.deepStrictEqual(r.headers, ["Player", "G"]);
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[1].G, "2");
});

test("pads short rows, ignores blank lines, handles empty input", () => {
  const r = parseCSV("A,B,C\n1,2\n\n3,4,5\n");
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[0].C, "");
  assert.deepStrictEqual(parseCSV(""), { headers: [], rows: [] });
});

test("typeRows converts numbers but keeps text columns as text", () => {
  const r = typeRows(parseCSV("Player,Team,G,WNBAPER\n23,TOT,41,-3.705\n"));
  assert.strictEqual(r.rows[0].Player, "23");
  assert.strictEqual(r.rows[0].G, 41);
  assert.strictEqual(r.rows[0].WNBAPER, -3.705);
});

test("typeRows keeps a player ID as text even if it looks like a number", () => {
  const r = typeRows(parseCSV("Player,PlayerID\nA,007\n"));
  assert.strictEqual(r.rows[0].PlayerID, "007");
});

test("typeRows keeps a recorded name as text even if it looks like a number", () => {
  assert.strictEqual(typeRows(parseCSV("PlayerID,Name\nx,23\n")).rows[0].Name, "23");
});

test("parses a real project file", () => {
  const fs = require("fs");
  const r = typeRows(parseCSV(fs.readFileSync("data/Metrics/2026Metrics.csv", "utf8")));
  assert.deepStrictEqual(r.headers, ["Player", "PlayerID", "Pos", "G", "MP", "WinScore", "Efficiency", "NBAPER", "WNBAPER"]);
  assert.strictEqual(r.rows.length, 238);
  assert.strictEqual(typeof r.rows[0].G, "number");
  assert.strictEqual(typeof r.rows[0].MP, "number");
  assert.strictEqual(typeof r.rows[0].WNBAPER, "number");
});

test("formatUpdated gives Central time and a relative age", () => {
  const now = Date.parse("2026-12-19T06:01:49Z");
  const f = formatUpdated("2026-12-19T03:01:49Z\n", now);
  assert.strictEqual(f.text, "Dec 18, 9:01 PM CT");
  assert.strictEqual(f.ago, "3 hours ago");
  assert.strictEqual(formatUpdated("not a date"), null);
});
