/* Shared site script: header/footer, CSV loading, "last updated" label.
 * Plain JavaScript, no dependencies. Also loadable from Node for tests
 * (see tests/site/site.test.js). */
(function (root) {
  "use strict";

  /* ---------- pure helpers (tested in Node) ---------- */

  // Parse CSV text into { headers, rows }. Handles a BOM, CRLF line endings,
  // quoted fields with commas, newlines and doubled quotes, and short rows.
  // Data files are read forgivingly; a caller that must not can check two flags, set only when true:
  // `badQuotes` (a quoted field never closed, or had text after it) and `uneven` (a row whose
  // field count differs from the header's).
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    var records = [], row = [], field = "", inQuotes = false, closed = false, badQuotes = false, i = 0, c;
    for (; i < text.length; i++) {
      c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; closed = true; }
        } else { field += c; }
      } else if (c === '"' && field === "" && !closed) { inQuotes = true; }   // elsewhere a quote is text
      else if (c === ",") { row.push(field); field = ""; closed = false; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = ""; closed = false;
        records.push(row); row = [];
      } else { field += c; if (closed) badQuotes = true; }
    }
    if (field !== "" || row.length) { row.push(field); records.push(row); }
    records = records.filter(function (r) { return !(r.length === 1 && r[0].trim() === ""); });
    if (!records.length) return { headers: [], rows: [] };
    var headers = records[0].map(function (h) { return h.trim(); });
    var rows = records.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, k) { o[h] = r[k] === undefined ? "" : r[k].trim(); });
      return o;
    });
    var parsed = { headers: headers, rows: rows };
    if (badQuotes || inQuotes) parsed.badQuotes = true;
    if (records.some(function (r) { return r.length !== headers.length; })) parsed.uneven = true;
    return parsed;
  }

  // Convert numeric-looking strings to numbers, except in the named text columns.
  var TEXT_COLUMNS = { Player: 1, Name: 1, PlayerID: 1, Team: 1, Pos: 1 };
  function typeRows(parsed) {
    parsed.rows.forEach(function (o) {
      parsed.headers.forEach(function (h) {
        var v = o[h];
        if (!TEXT_COLUMNS[h] && /^-?\d+(\.\d+)?$/.test(v)) o[h] = Number(v);
      });
    });
    return parsed;
  }

  // "2026-12-19T03:01:49Z" -> { text: "Dec 18, 9:01 PM CT", ago: "3 hours ago" }
  function formatUpdated(iso, nowMs) {
    var d = new Date(String(iso).trim());
    if (isNaN(d)) return null;
    var text = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true
    }).format(d) + " CT";
    var mins = Math.max(0, Math.floor(((nowMs === undefined ? Date.now() : nowMs) - d.getTime()) / 60000));
    var ago;
    if (mins < 1) ago = "just now";
    else if (mins < 60) ago = mins + (mins === 1 ? " minute ago" : " minutes ago");
    else if (mins < 1440) { var h = Math.floor(mins / 60); ago = h + (h === 1 ? " hour ago" : " hours ago"); }
    else { var days = Math.floor(mins / 1440); ago = days + (days === 1 ? " day ago" : " days ago"); }
    return { text: text, ago: ago };
  }

  var api = { parseCSV: parseCSV, typeRows: typeRows, formatUpdated: formatUpdated };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------- browser only ---------- */

  var script = document.currentScript;
  // assets/site.js lives one level below the site root, so the root is "../".
  var BASE = script ? new URL("../", script.src).href : "/";

  function url(path) { return new URL(path, BASE).href; }

  function loadText(path) {
    return fetch(url(path)).then(function (r) {
      if (!r.ok) throw new Error("Could not load " + path + " (HTTP " + r.status + ")");
      return r.text();
    });
  }
  function loadCSV(path) {
    return loadText(path).then(function (t) { return typeRows(parseCSV(t)); });
  }

  function showStatus(el, message, isError) {
    el.innerHTML = "";
    var p = document.createElement("p");
    p.className = "status" + (isError ? " err" : "");
    p.setAttribute("role", isError ? "alert" : "status");
    p.textContent = message;
    el.appendChild(p);
  }

  function updatedLabel() {
    return loadText("data/Metrics/last_updated.txt").then(function (t) {
      var f = formatUpdated(t);
      return f ? "Updated " + f.text + " (" + f.ago + ")" : "";
    }).catch(function () { return ""; });
  }

  var NAV = [
    { key: "teams", label: "Teams", href: "team.html" },
    { key: "players", label: "Players", href: "players.html" },
    { key: "methodology", label: "Methodology", href: "index.html#method" }
  ];

  function headerHTML(active) {
    var links = NAV.map(function (n) {
      return '<a href="' + url(n.href) + '"' + (n.key === active ? ' aria-current="page"' : "") + ">" + n.label + "</a>";
    }).join("");
    return '<a class="skip" href="#main">Skip to content</a>' +
      '<header class="top"><div class="wrap"><a class="brand" href="' + url("index.html") + '">' +
      '<svg class="mark" viewBox="0 0 32 32" fill="none" stroke-width="2.4" aria-hidden="true"><circle cx="16" cy="16" r="13"/><path d="M3 16h26M16 3c-6 5-6 21 0 26M16 3c6 5 6 21 0 26"/></svg>' +
      'WNBA PLAYER RATING</a><nav aria-label="Primary">' + links + "</nav></div></header>";
  }

  function footerHTML() {
    return '<footer><div class="wrap"><div><p><strong class="foot-name">WNBA Player Rating</strong></p>' +
      "<p>An independent, open-source project. Not affiliated with or endorsed by the WNBA, ESPN or any team. " +
      "Stats from Basketball-Reference, used for non-commercial education.</p></div>" +
      '<div><p><a href="https://github.com/smonroe6/WNBA-Player-Rating">GitHub</a></p>' +
      '<p><a href="https://github.com/smonroe6/WNBA-Player-Rating/tree/main/data">Data files</a></p>' +
      '<p><a href="https://github.com/smonroe6/WNBA-Player-Rating/blob/main/LICENSE">MIT license</a></p>' +
      '<p><a href="https://github.com/smonroe6/WNBA-Player-Rating/blob/main/ACCESSIBILITY.md">Accessibility</a></p>' +
      '<p id="site-updated"></p></div></div></footer>';
  }

  // Header goes in as soon as <body> exists; footer waits until the page has been parsed.
  function mountHeader() {
    var active = document.body.getAttribute("data-nav") || (location.hash === "#method" ? "methodology" : "");
    document.body.insertAdjacentHTML("afterbegin", headerHTML(active));
    window.addEventListener("hashchange", function () {
      var m = document.querySelector('header nav a[href$="#method"]');
      if (!m || document.body.getAttribute("data-nav")) return;
      if (location.hash === "#method") m.setAttribute("aria-current", "page"); else m.removeAttribute("aria-current");
    });
    if (!document.querySelector('link[rel~="icon"]')) {
      var l = document.createElement("link");
      l.rel = "icon"; l.type = "image/svg+xml"; l.href = url("assets/favicon.svg");
      document.head.appendChild(l);
    }
  }
  function mountFooter() {
    var main = document.querySelector("main");
    if (main && !main.id) main.id = "main";
    if (main && !main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1"); // lets the skip link move focus
    document.body.insertAdjacentHTML("beforeend", footerHTML() +
      '<div id="site-live" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></div>');
    updatedLabel().then(function (t) { var el = document.getElementById("site-updated"); if (el && t) el.textContent = "Data: " + t.replace(/^Updated /, "updated "); });
  }

  // Tell screen reader users about a change that happens without a page load
  // (for example "Showing 152 of 238 players"). Clearing first makes repeats announce.
  function announce(message) {
    var el = document.getElementById("site-live");
    if (!el) return;
    el.textContent = "";
    window.setTimeout(function () { el.textContent = message; }, 50);
  }

  if (document.body) mountHeader();
  else document.addEventListener("DOMContentLoaded", mountHeader);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountFooter);
  else mountFooter();

  root.Site = {
    base: BASE, url: url, loadText: loadText, loadCSV: loadCSV,
    parseCSV: parseCSV, showStatus: showStatus, announce: announce, updatedLabel: updatedLabel
  };
})(typeof window !== "undefined" ? window : globalThis);
