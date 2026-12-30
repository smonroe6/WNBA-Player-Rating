#!/usr/bin/env node
/* Browser checks for the static site: console errors, failed requests, internal links, page metadata, axe-core scan.
 *
 * Needs the dev dependencies in package.json (puppeteer-core, axe-core; Node 22.12 or newer) and an installed Chrome:
 *   npm ci
 * Run:  node tests/site/browser_check.js [--chrome "/path/to/chrome"] [--workers 4]
 * Pages are checked by several browsers at once (4 by default); --workers 1 checks them one at a time.
 * Exit code is 1 if anything fails, 2 if the check itself could not run.
 */
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const { crawl, linkFollower, parseWorkers } = require("./crawl.js");
const { startBrowsers } = require("./browsers.js");
const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const ROOT = path.resolve(__dirname, "../..");
const CHROME = (process.argv.includes("--chrome") ? process.argv[process.argv.indexOf("--chrome") + 1] : null) ||
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".csv": "text/csv", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain", ".png": "image/png" };

// Static server that, like GitHub Pages, answers a missing path with 404.html and status 404.
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(ROOT, p === "/" ? "index.html" : p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/html" }); return res.end(fs.readFileSync(path.join(ROOT, "404.html")));
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(fs.readFileSync(f));
});

// The seasons with files in a folder, league or team files, so that adding a season needs no edit here.
const yearsIn = (dir) => fs.readdirSync(path.join(ROOT, dir)).map((f) => /^(\d{4})(Team)?(Metrics|Data)\.csv$/.exec(f)).filter(Boolean).map((m) => Number(m[1]));
const NEWEST = Math.max(...yearsIn("data/Metrics"), ...yearsIn("data/Cleaned"));

// The site asks for this calendar year's files first and steps back on 404, so a 404 for a season newer than any
// on disk is how it works. A 404 for any other file is a real missing file.
function notPublishedYet(url, base) {
  const m = url.startsWith(base) && /^data\/(?:Metrics\/(\d{4})Metrics|Cleaned\/(\d{4})Data)\.csv$/.exec(url.slice(base.length));
  return !!m && Number(m[1] || m[2]) > NEWEST;
}

// No two players in the data share a name, so one page gets a second "A'ja Wilson" added to the CSVs it loads.
const SHARED = "player.html?name=A%27ja%20Wilson&shared-name-test", TWIN = "wilsoa99w";
const seasonFiles = (y) => ["data/Metrics/" + y + "Metrics.csv", "data/Cleaned/" + y + "Data.csv"];
// the seasons she has played; the twin is added to the newest of them
const WILSON = [...new Set(yearsIn("data/Metrics"))].sort().filter((y) => {
  const f = path.join(ROOT, seasonFiles(y)[0]);
  return fs.existsSync(f) && fs.readFileSync(f, "utf8").includes(",wilsoa01w,");
});
const TWIN_YEAR = WILSON[WILSON.length - 1], TWIN_FILES = seasonFiles(TWIN_YEAR);
function addTwin(csv) {
  const lines = csv.trimEnd().split("\n");
  const twin = lines.find((l) => l.includes(",wilsoa01w,")).replace(",wilsoa01w,", "," + TWIN + ",");
  return lines.concat(twin).join("\n") + "\n";
}

// One page gets a server error for an older season: it must say so, not drop that season's players.
const BROKEN = "player.html?id=wilsoa01w&load-error-test", BROKEN_FILE = "data/Metrics/2024Metrics.csv";

// The home page, the team page and one players season also get a server error.
const HOME_BROKEN = "index.html?load-error-test", TEAM_BROKEN = "team.html?team=LVA&season=2024&load-error-test";
const SEASON_BROKEN = "players.html?season=2024&load-error-test";
// the home page only asks for the newest season, so that is the file to break
const NEWEST_FILE = "data/Metrics/" + fs.readdirSync(path.join(ROOT, "data/Metrics")).filter((f) => /^\d{4}Metrics\.csv$/.test(f)).sort().pop();

// The recorded-names file: missing (404) leaves pages working without old names; any other failure is shown.
const NAMES_FILE = "data/PlayerNames.csv";
const OLD_SEARCH = "players.html?season=2026&q=Megan%20Gustafson&min=all";          // search by an old name, in a season she played
const NO_NAMES_SEARCH = "players.html?season=2026&q=Megan%20Gustafson&min=all&no-names-test";   // finds nothing without the file
const NO_NAMES_LINK = "player.html?name=Megan%20Gustafson&no-names-test";
const NO_NAMES_ID = "player.html?id=gustame01w&no-names-test";
const BAD_NAMES_TABLE = "players.html?names-error-test";
const BAD_NAMES_PLAYER = "player.html?id=wilsoa01w&names-error-test";

// Pages that are served one failing request on purpose.
const FAILS = {
  [BROKEN]: { file: BROKEN_FILE, status: 500 },
  [HOME_BROKEN]: { file: NEWEST_FILE, status: 500 },
  [TEAM_BROKEN]: { file: "data/Metrics/2024TeamMetrics.csv", status: 500 },
  [SEASON_BROKEN]: { file: BROKEN_FILE, status: 500 },
  [NO_NAMES_SEARCH]: { file: NAMES_FILE, status: 404 }, [NO_NAMES_LINK]: { file: NAMES_FILE, status: 404 },
  [NO_NAMES_ID]: { file: NAMES_FILE, status: 404 },
  [BAD_NAMES_TABLE]: { file: NAMES_FILE, status: 500 }, [BAD_NAMES_PLAYER]: { file: NAMES_FILE, status: 500 }
};

// Text that must be on a page (a real player-and-team case, not just "no errors").
const EXPECT = {
  "player.html?id=wilsoa01w": ["A'ja Wilson"],
  "player.html?name=A%27ja%20Wilson&season=2024": ["2024 season ·"],
  [BROKEN]: ["The player data could not be loaded"],
  [HOME_BROKEN]: ["The leaders could not be loaded", "Try again"],
  [TEAM_BROKEN]: ["The team data could not be loaded", "Try again"],
  [SEASON_BROKEN]: ["The 2024 table could not be loaded", "Try again"],
  [OLD_SEARCH]: ["Showing 1 of", "Megan DiLeo"],
  [NO_NAMES_SEARCH]: ["No players match"],
  [NO_NAMES_LINK]: ["No player named"],
  [NO_NAMES_ID]: ["Megan DiLeo"],
  [BAD_NAMES_TABLE]: ["could not be loaded. (Could not load data/PlayerNames.csv (HTTP 500))", "Try again"],
  [BAD_NAMES_PLAYER]: ["could not be loaded. (Could not load data/PlayerNames.csv (HTTP 500))", "Try again"],
  [SHARED]: ["More than one player is named", "Choose a player", "Las Vegas Aces · " + WILSON.join(", "), "Las Vegas Aces · " + TWIN_YEAR],
  "team.html?team=PHO&season=2026": ["DeWanna Bonner", "partial season · 1,021 min with PHO"],
  "team.html?team=ATL&season=2026": ["DeWanna Bonner", "partial season · 104 min with ATL"]
};

// Error pages must say so in the page title too (WCAG 2.4.2), not keep the generic one.
const TITLE_HAS = {
  "player.html?id=wilsoa01w": "a'ja wilson ratings", "player.html?name=A%27ja%20Wilson": "a'ja wilson ratings",
  "player.html?name=A%27ja%20Wilson&season=2024": "a'ja wilson ratings", "player.html?name=Megan%20Gustafson": "megan dileo ratings",   // an old name link
  [NO_NAMES_LINK]: "not found", [NO_NAMES_ID]: "megan dileo ratings",
  "team.html?team=XXX": "not found", "player.html?name=nobody": "not found", "player.html?id=nobody": "not found", [SHARED]: "players named",
  [BROKEN]: "player data could not be loaded", [BAD_NAMES_PLAYER]: "player data could not be loaded", [BAD_NAMES_TABLE]: "player data could not be loaded",
  [HOME_BROKEN]: "leaders could not be loaded", [TEAM_BROKEN]: "team data could not be loaded", [SEASON_BROKEN]: "2024 ratings could not be loaded"
};

// Pages that retry without reloading: once the request works again, "Try again" must load the content, and the
// title must drop the failure while it loads and be the normal one after.
const RECOVERS = {
  [HOME_BROKEN]: { button: "#board-body button", content: "#board-body ol.rows", title: "WNBA Player Rating: ratings for every player" },
  [SEASON_BROKEN]: { button: "#table-area button", content: "#table-area table", title: "2024 WNBA player ratings | WNBA Player Rating" }
};

// A player page rewrites its address to the ID and the season shown.
const ENDS_AT = {
  "player.html?id=wilsoa01w": /\?id=wilsoa01w&season=\d{4}$/,
  "player.html?name=A%27ja%20Wilson": /\?id=wilsoa01w&season=\d{4}$/,
  "player.html?name=A%27ja%20Wilson&season=2024": /\?id=wilsoa01w&season=2024$/,
  "player.html?name=Megan%20Gustafson": /\?id=gustame01w&season=\d{4}$/
};

const SEED = [
  "index.html", "players.html", "players.html?season=2024&team=LVA&q=wil", "players.html?q=zzzz",
  "player.html?id=wilsoa01w", "player.html?id=nobody", "player.html?name=Megan%20Gustafson", SHARED, BROKEN,
  OLD_SEARCH, NO_NAMES_SEARCH, NO_NAMES_LINK, NO_NAMES_ID, BAD_NAMES_TABLE, BAD_NAMES_PLAYER,
  HOME_BROKEN, TEAM_BROKEN, SEASON_BROKEN,
  "player.html?name=A%27ja%20Wilson&season=2024",
  "player.html?name=A%27ja%20Wilson", "player.html?name=nobody", "team.html", "team.html?team=LVA",
  "team.html?team=TOR&season=2025", "team.html?team=XXX", "404.html",
  // traded players appear on each team they played for, marked as a partial season
  "team.html?team=PHO&season=2026", "team.html?team=ATL&season=2026",
  // odd parameters must fall back safely, never show an error page
  "team.html?team=LVA&season=2025.5&sort=__proto__", "players.html?season=2025.5&sort=constructor&dir=asc", "player.html?name=A%27ja%20Wilson&season=abc"
];

(async () => {
  const workers = parseWorkers(process.argv.slice(2), os.availableParallelism());
  const puppeteer = (await import(require("url").pathToFileURL(require.resolve("puppeteer-core")).href)).default;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const listed = process.env.CHECK_PAGES ? process.env.CHECK_PAGES.split(",") : null;   // CHECK_PAGES=a.html,b.html checks just those pages (for trying a change quickly)
  const links = linkFollower({ base, listedOnly: !!listed });

  // Runs in a browser of its own: keyboard focus only behaves like a real visit in the front tab.
  async function visit(rel, browser) {
    const page = await browser.newPage();
    const errs = [];
    page.on("console", (m) => { if (m.type() === "error" && !notPublishedYet(m.location().url || "", base)) errs.push("console: " + m.text()); });
    page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
    page.on("requestfailed", (r) => errs.push("request failed: " + r.url()));
    page.on("response", (r) => { if (r.status() >= 400 && !/404\.html/.test(rel) && !r.url().endsWith(rel.split("?")[0]) && !(r.status() === 404 && notPublishedYet(r.url(), base))) errs.push(r.status() + " " + r.url()); });
    if (rel === SHARED) {
      await page.setRequestInterception(true);
      page.on("request", (r) => {
        const file = TWIN_FILES.find((f) => r.url() === base + f);
        if (file) r.respond({ status: 200, contentType: "text/csv", body: addTwin(fs.readFileSync(path.join(ROOT, file), "utf8")) });
        else r.continue();
      });
    }
    const fail = FAILS[rel];
    let failing = true;
    if (fail) {
      await page.setRequestInterception(true);
      page.on("request", (r) => {
        if (r.url() !== base + fail.file) r.continue();
        else if (failing) r.respond({ status: fail.status, body: "" });
        else setTimeout(() => r.continue(), 500);   // a retry is held back so the loading state can be looked at
      });
    }
    const resp = await page.goto(base + rel, { waitUntil: "networkidle0" });
    const expect404 = rel === "404.html" || rel.startsWith("nope");
    if (!expect404 && resp.status() !== 200) errs.push("page status " + resp.status());
    // the table never loaded here: typing in its search box must not raise a script error
    if (rel === BAD_NAMES_TABLE) await page.type("#f-q", "wil");
    await new Promise((r) => setTimeout(r, 300));
    const meta = await page.evaluate(() => ({
      title: document.title, desc: !!document.querySelector('meta[name=description]'), og: !!document.querySelector('meta[property="og:title"]'),
      icon: !!document.querySelector('link[rel=icon]'), h1: document.querySelectorAll("h1").length, lang: document.documentElement.lang,
      links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"))
    }));
    if (fail) {   // the failed request itself is the point of this page; nothing else may fail
      const expected = (e) => e === fail.status + " " + base + fail.file || e.startsWith("console: Failed to load resource") && e.includes(String(fail.status));
      errs.splice(0, errs.length, ...errs.filter((e) => !expected(e)));
    }
    // the site links players by ID; a name link would still resolve, so check the address itself
    const byName = meta.links.find((h) => /player\.html\?name=/.test(h));
    if (byName) errs.push("player link by name instead of ID: " + byName);
    if (!meta.title || meta.title === "Player | WNBA Player Rating") errs.push("title not set: " + meta.title);
    if (!meta.icon) errs.push("no favicon link");
    if (!meta.h1 || meta.h1 !== 1) errs.push("h1 count " + meta.h1);
    if (!meta.lang) errs.push("no html lang");
    if (rel !== "404.html" && (!meta.desc || !meta.og)) errs.push("missing description or og:title");
    if (TITLE_HAS[rel] && !meta.title.toLowerCase().includes(TITLE_HAS[rel])) errs.push("title should say '" + TITLE_HAS[rel] + "': " + meta.title);
    if (ENDS_AT[rel] && !ENDS_AT[rel].test(page.url())) errs.push("address not rewritten to the ID and season: " + page.url());
    for (const want of EXPECT[rel] || []) {
      const text = await page.evaluate(() => document.body.innerText);
      if (!text.includes(want)) errs.push("expected text not found: " + want);
    }
    await page.evaluate(axeSource);
    const axe = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
    axe.violations.forEach((v) => errs.push(`axe ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes, e.g. ${v.nodes[0].target.join(" ")})`));
    // axe cannot see these two: keyboard focus that shows nothing, and tiny click targets (WCAG 2.4.7, 2.5.8)
    const small = await page.evaluate(() => [...document.querySelectorAll("a[href],button,select,input,textarea,summary,[tabindex]")]
      .map((e) => ({ e, r: e.getBoundingClientRect(), cs: getComputedStyle(e) }))
      .filter((x) => x.r.width && x.r.height && x.cs.visibility !== "hidden" && !x.e.closest("[hidden],[aria-hidden=true]") && !x.e.matches(".skip"))
      .filter((x) => x.cs.display !== "inline" && (x.r.width < 24 || x.r.height < 24))
      .map((x) => x.e.tagName.toLowerCase() + (x.e.className ? "." + x.e.className : "") + " " + Math.round(x.r.width) + "x" + Math.round(x.r.height)));
    [...new Set(small)].slice(0, 3).forEach((s) => errs.push("click target under 24px: " + s));
    const noFocus = [];
    for (let i = 0; i < 80; i++) { // the first 80 stops are enough to reach every kind of control on a page
      await page.keyboard.press("Tab");
      const s = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const rgba = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        // what the ring is drawn on: the parent for a ring outside the element, the element itself for a ring drawn inside it
        const bgOf = (n) => { for (; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0)) return c; } return [255, 255, 255]; };
        const cs = getComputedStyle(e);
        const name = e.tagName.toLowerCase() + (e.className ? "." + e.className : "") + " " + (e.textContent || "").trim().slice(0, 20);
        // only a real outline counts: a decorative box-shadow was already there before the element got focus
        if (cs.outlineStyle === "none" || parseFloat(cs.outlineWidth) < 2) return name + " (no outline)";
        const ring = rgba(cs.outlineColor);
        if (ring.length >= 4 && ring[3] === 0) return name + " (transparent outline)";
        const a = lum(ring), b = lum(bgOf(parseFloat(cs.outlineOffset) >= 0 ? e.parentElement : e));
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return ratio < 3 ? name + " (focus ring only " + ratio.toFixed(2) + ":1)" : "";
      });
      if (s) noFocus.push(s);
    }
    [...new Set(noFocus)].slice(0, 3).forEach((s) => errs.push("keyboard focus not clearly visible: " + s));
    // form field borders are what shows where a field is, so they need 3:1 against the page (WCAG 1.4.11)
    const weak = await page.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const bgOf = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const m = getComputedStyle(n).backgroundColor; if (m && !/rgba\(.*, 0\)|transparent/.test(m)) return rgb(m); } return [255, 255, 255]; };
      return [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")].filter((e) => e.getClientRects().length).map((e) => {
        const a = lum(rgb(getComputedStyle(e).borderTopColor)), b = lum(bgOf(e));
        return { n: e.id || e.tagName, r: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      }).filter((x) => x.r < 3).map((x) => x.n + " " + x.r.toFixed(2) + ":1");
    });
    weak.forEach((w) => errs.push("form field border under 3:1: " + w));
    // reflow (WCAG 1.4.10) and text spacing (1.4.12): at 320px wide, with the spacing the criterion names, the page must not scroll sideways
    await page.setViewport({ width: 320, height: 800 });
    await page.addStyleTag({ content: "*{line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important}" });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) errs.push("page scrolls sideways at 320px with text spacing (" + over + "px too wide)");
    const clipped = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => {
      if (!e.getClientRects().length || e.closest(".sr-only,.tablewrap,svg,.skip") || !e.textContent.trim()) return false;
      const c = getComputedStyle(e);
      return (c.overflow === "hidden" || c.overflowX === "hidden") && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1);
    }).map((e) => e.tagName.toLowerCase() + (e.className ? "." + e.className : "")));
    [...new Set(clipped)].slice(0, 3).forEach((c) => errs.push("text clipped at 320px with text spacing: " + c));
    const retry = RECOVERS[rel];
    if (retry) {
      failing = false;
      await page.click(retry.button);
      const loading = await page.title();
      if (loading.includes("could not be loaded")) errs.push("title still reports the failure while loading again: " + loading);
      const loaded = await page.waitForSelector(retry.content, { timeout: 5000 }).catch(() => null);
      if (!loaded) errs.push("Try again did not load " + retry.content);
      const title = await page.title();
      if (title !== retry.title) errs.push("title after Try again should be '" + retry.title + "': " + title);
    }
    await page.close();
    // the added player exists only on this page, so its link is not followed
    return { rel, errs, title: meta.title, links: meta.links.filter((h) => !h.includes(TWIN)) };
  }

  const pool = startBrowsers({ count: workers, launch: () => puppeteer.launch({ executablePath: CHROME, headless: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, args: ["--no-sandbox"] }) });
  let report;
  try {
    report = await crawl({ seed: listed || SEED, workers: await pool.ready, visit, linksFrom: (r) => links.follow(r.links, r.rel) });
  } catch (e) {
    if (pool.stopping()) return;   // interrupted: the errors are from closing the browsers, and the pool exits
    throw e;
  } finally {
    await pool.close();
    server.close();
  }
  if (pool.stopping()) return;
  const problems = report.flatMap((r) => r.errs.map((e) => r.rel + " :: " + e));
  report.forEach((r) => console.log((r.errs.length ? "FAIL " : "ok   ") + r.rel + "  [" + r.title + "]"));
  links.skipped.forEach((r) => console.log("skip " + r + " (generated by R, out of scope)"));
  console.log(`\n${report.length} pages checked, ${problems.length} problems`);
  problems.forEach((p) => console.log("  - " + p));
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e.message && e.message.startsWith("--workers") ? e.message : e); process.exit(2); });
