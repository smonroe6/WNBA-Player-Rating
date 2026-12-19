/* Maps the old site's URLs to the new pages. Used by 404.html; tested in Node. */
(function (root) {
  "use strict";
  var OLD_TEAM = { PDX: "POR" };   // the old site called Portland PDX

  // path: location.pathname, search: location.search. Returns a relative new URL, or null if unknown.
  function mapLegacy(path, search) {
    var p = String(path || "").replace(/^.*?\/visuals\//, "visuals/");
    if (p.indexOf("visuals/") !== 0) {
      return /(^|\/)index\.md$/.test(p) ? "index.html" : null;
    }
    search = search || "";
    var m;
    if ((m = /^visuals\/League\/(\d{4})Metrics(?:\.html)?$/.exec(p))) return "players.html?season=" + m[1];
    if (/^visuals\/League\/LeagueNav(\.html)?$/.test(p)) return "players.html";
    if (/^visuals\/MetricsNav(\.html)?$/.test(p)) return "index.html";
    if (/^visuals\/CurrentSeason\/CurrentSeasonNav(\.html)?$/.test(p)) return "team.html";
    if ((m = /^visuals\/CurrentSeason\/([A-Z]{3})(?:\.html)?$/.exec(p))) {
      if (m[1] === "TOT") return "players.html?team=TOT";
      return "team.html?team=" + (OLD_TEAM[m[1]] || m[1]);
    }
    if (/^visuals\/player(\.html)?$/.test(p)) {
      var name = new URLSearchParams(search).get("name");
      return name ? "player.html?name=" + encodeURIComponent(name) : "players.html";
    }
    return null;
  }

  // The site's base path: "/WNBA-Player-Rating/" on GitHub Pages, "/" anywhere else.
  function basePath(path) {
    var m = /^(\/WNBA-Player-Rating\/)/.exec(path || "");
    return m ? m[1] : "/";
  }

  var api = { mapLegacy: mapLegacy, basePath: basePath };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Legacy = api;
})(typeof window !== "undefined" ? window : globalThis);
