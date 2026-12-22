/* League data helpers: team list, season loading, minutes qualifier.
 * Pure functions are tested in Node (tests/site/data.test.js). */
(function (root) {
  "use strict";

  // The 15 teams in the current season data. Chips show the 3-letter code; names are for people.
  var TEAMS = [
    { code: "ATL", place: "Atlanta", nick: "Dream" },
    { code: "CHI", place: "Chicago", nick: "Sky" },
    { code: "CON", place: "Connecticut", nick: "Sun" },
    { code: "DAL", place: "Dallas", nick: "Wings" },
    { code: "GSV", place: "Golden State", nick: "Valkyries" },
    { code: "IND", place: "Indiana", nick: "Fever" },
    { code: "LAS", place: "Los Angeles", nick: "Sparks" },
    { code: "LVA", place: "Las Vegas", nick: "Aces" },
    { code: "MIN", place: "Minnesota", nick: "Lynx" },
    { code: "NYL", place: "New York", nick: "Liberty" },
    { code: "PHO", place: "Phoenix", nick: "Mercury" },
    { code: "POR", place: "Portland", nick: "Fire" },
    { code: "SEA", place: "Seattle", nick: "Storm" },
    { code: "TOR", place: "Toronto", nick: "Tempo" },
    { code: "WAS", place: "Washington", nick: "Mystics" }
  ];

  var METRICS = [
    { key: "WNBAPER", label: "WNBA PER" },
    { key: "NBAPER", label: "NBA PER" },
    { key: "WinScore", label: "Win Score" },
    { key: "Efficiency", label: "Efficiency" }
  ];

  // Names that old player.html?name= links may carry but no data file has any more, by player ID.
  var OLD_NAMES = {
    gustame01w: ["Megan Gustafson"],
    coffeni01w: ["Nia Coffey"],
    hamzoel01w: ["Eliška Hamzová"],
    diabyka01w: ["Kadidja Diaby"],
    akoamo01w: ["Monique Akoa-Makani"],
    carrera01w: ["Raquel Carrera Quintana"]
  };

  var MINUTES_PER_TEAM_GAME = 7;
  var FIRST_SEASON = 2023;

  function teamName(code) {
    for (var i = 0; i < TEAMS.length; i++) if (TEAMS[i].code === code) return TEAMS[i].place + " " + TEAMS[i].nick;
    return code === "TOT" ? "Multiple teams" : code;
  }

  // "F-C" -> "Forward-Center" (the data uses single letters)
  var POS = { G: "Guard", F: "Forward", C: "Center" };
  function posName(pos) {
    if (!pos) return "";
    return String(pos).split("-").map(function (p) { return POS[p] || p; }).join("-");
  }

  function median(nums) {
    var a = nums.slice().sort(function (x, y) { return x - y; });
    if (!a.length) return 0;
    var m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  // Games each team has played so far: the most games any one of its players has appeared in.
  // Players who were traded appear once under "TOT" and are not counted here.
  function teamGames(rows) {
    var byTeam = {};
    rows.forEach(function (r) {
      if (!r.Team || r.Team === "TOT" || !(r.G > 0)) return;
      if (!(byTeam[r.Team] >= r.G)) byTeam[r.Team] = r.G;
    });
    return byTeam;
  }

  // The standard games-played figure for the league: the median across teams, so one
  // postponed game does not move it.
  function leagueGames(rows) {
    var g = teamGames(rows);
    return median(Object.keys(g).map(function (k) { return g[k]; }));
  }

  // Minimum minutes to qualify: 7 per team game played so far. `share` scales it
  // (1 = qualified, 0.5 = relaxed, 0 = everyone).
  function minMinutes(rows, share) {
    share = share === undefined ? 1 : share;
    return Math.round(leagueGames(rows) * MINUTES_PER_TEAM_GAME * share);
  }

  // One metric row plus the counting stats it was computed from.
  function withTotals(m, t) {
    var g = t.G || 0;
    return Object.assign({}, m, {
      Team: t.Team || "", G: g, MP: t.MP || 0,
      PTS: t.PTS || 0, TRB: t.TRB || 0, AST: t.AST || 0,
      MPG: g ? (t.MP || 0) / g : 0, PPG: g ? (t.PTS || 0) / g : 0,
      RPG: g ? (t.TRB || 0) / g : 0, APG: g ? (t.AST || 0) / g : 0
    });
  }

  // Join metric rows with season totals (team, games, minutes) by player ID.
  function joinSeason(metrics, totals) {
    var by = Object.create(null);
    totals.forEach(function (t) { by[t.PlayerID] = t; });
    return metrics.map(function (m) { return withTotals(m, by[m.PlayerID] || {}); });
  }

  // Join per-team metric rows with per-team stats. A traded player has one row for
  // each team, so the key is player ID + team. `Partial` is true for those rows: the
  // stats are only what the player earned with that team.
  function joinStints(metrics, stints) {
    var by = {};
    stints.forEach(function (t) { by[t.PlayerID + "\u0000" + t.Team] = t; });
    return metrics.map(function (m) {
      var t = by[m.PlayerID + "\u0000" + m.Team] || {};
      return Object.assign(withTotals(m, t), { Team: m.Team, Partial: t.Partial === 1 });
    });
  }

  // One team's roster from per-team rows. Players under the minimum minutes (with
  // this team) always sit below the rest, so a 3-game fluke never tops the roster.
  function rosterRows(stints, teamCode, minMP, sortKey, dir) {
    var rows = stints.filter(function (r) { return r.Team === teamCode; });
    var q = sortRows(rows.filter(function (r) { return r.MP >= minMP; }), sortKey, dir);
    var low = sortRows(rows.filter(function (r) { return r.MP < minMP; }), sortKey, dir);
    return q.concat(low);
  }

  // Lower-case, accent-free text for forgiving name search ("Juhasz" finds "Juhász").
  function norm(str) {
    return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  // opts: { team: "LVA" | "all", minMP: number, query: string }
  function filterRows(rows, opts) {
    opts = opts || {};
    var q = norm(opts.query || "");
    return rows.filter(function (r) {
      if (opts.team && opts.team !== "all" && r.Team !== opts.team) return false;
      if (opts.minMP && r.MP < opts.minMP) return false;
      if (q && norm(r.Player).indexOf(q) === -1) return false;
      return true;
    });
  }

  // Sort a copy. Text columns compare as words (Team by its full name); ties fall back to player name, then ID.
  function sortRows(rows, key, dir) {
    var sign = dir === "asc" ? 1 : -1;
    return rows.slice().sort(function (a, b) {
      var x = key === "Team" ? teamName(a.Team) : a[key], y = key === "Team" ? teamName(b.Team) : b[key];
      var nx = typeof x === "number", ny = typeof y === "number";
      // players with no rating (zero minutes) always sort last, in either direction
      if (key !== "Player" && key !== "Pos" && key !== "Team" && nx !== ny) return nx ? -1 : 1;
      var c = (nx && ny) ? x - y : String(x).localeCompare(String(y));
      return c !== 0 ? c * sign : a.Player.localeCompare(b.Player) || String(a.PlayerID).localeCompare(String(b.PlayerID));
    });
  }

  // Columns that start ascending on first click (words); numbers start descending (best first).
  function defaultDir(key) { return key === "Player" || key === "Pos" || key === "Team" ? "asc" : "desc"; }

  function topBy(rows, metric, n, minMP) {
    return rows
      .filter(function (r) { return r.MP >= minMP && typeof r[metric] === "number"; })
      .sort(function (a, b) { return b[metric] - a[metric]; })
      .slice(0, n);
  }

  // Players above the minimum minutes who have a number for this rating.
  function qualified(rows, metric, minMP) {
    return rows.filter(function (r) { return r.MP >= minMP && typeof r[metric] === "number"; });
  }

  // Mean and best value among qualified players, for "versus the league" bars.
  function leagueStats(rows, metric, minMP) {
    var q = qualified(rows, metric, minMP);
    if (!q.length) return { avg: null, max: null, n: 0 };
    var sum = 0, max = -Infinity;
    q.forEach(function (r) { sum += r[metric]; if (r[metric] > max) max = r[metric]; });
    return { avg: sum / q.length, max: max, n: q.length };
  }

  // 1-based rank among qualified players (ties share a rank); null if this player does not qualify.
  function rankOf(rows, row, metric, minMP) {
    if (!row || row.MP < minMP || typeof row[metric] !== "number") return null;
    var better = qualified(rows, metric, minMP).filter(function (r) { return r[metric] > row[metric]; }).length;
    return better + 1;
  }

  // Exact name match, ignoring case and accents (apostrophes still count).
  function findPlayer(rows, name) {
    var n = norm(name || "");
    if (!n) return null;
    for (var i = 0; i < rows.length; i++) if (norm(rows[i].Player) === n) return rows[i];
    return null;
  }

  // Names that contain the text, shortest first, for "did you mean" lists.
  function suggestNames(names, query, limit) {
    var q = norm(query || "");
    if (!q) return [];
    // One entry per person: spellings that differ only by accents (Geiselsoder / Geiselsöder)
    // collapse to the accented one, since player.html finds her under either.
    var seen = Object.create(null);
    names.forEach(function (n) {
      var k = norm(n), have = seen[k];
      if (!have || (/[^\x00-\x7f]/.test(n) && !/[^\x00-\x7f]/.test(have))) seen[k] = n;
    });
    return Object.keys(seen).map(function (k) { return seen[k]; })
      .filter(function (n) { return norm(n).indexOf(q) !== -1; })
      .sort(function (a, b) { return a.length - b.length || a.localeCompare(b); })
      .slice(0, limit || 8);
  }

  // One entry per player ID across seasons: [{season, rows}] -> [{id, name, names, seasons, team}].
  // The name and team are from the newest season; `names` has every spelling, old ones included.
  function playerIndex(seasons) {
    var by = Object.create(null), out = [];
    seasons.slice().sort(function (a, b) { return a.season - b.season; }).forEach(function (s) {
      s.rows.forEach(function (r) {
        var e = by[r.PlayerID];
        if (!e) {
          e = by[r.PlayerID] = { id: r.PlayerID, names: hasKey(OLD_NAMES, r.PlayerID) ? OLD_NAMES[r.PlayerID].slice() : [], seasons: [] };
          out.push(e);
        }
        if (e.names.indexOf(r.Player) === -1) e.names.push(r.Player);
        if (e.seasons.indexOf(s.season) === -1) e.seasons.push(s.season);
        e.name = r.Player;
        e.team = r.Team;
      });
    });
    return out;
  }

  function findById(rows, id) {
    for (var i = 0; i < rows.length; i++) if (rows[i].PlayerID === id) return rows[i];
    return null;
  }

  // Every player who has gone by this name, ignoring case and accents (apostrophes still count).
  function idsByName(index, name) {
    var n = norm(name || "");
    if (!n) return [];
    return index.filter(function (e) { return e.names.some(function (x) { return norm(x) === n; }); });
  }

  // For two days the data files had UTF-8 names read as Latin-1 ("JuhÃ¡sz"), so a link may carry one.
  function ungarble(text) {
    if (!/^[\x00-\xff]*$/.test(text)) return text;
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(text, function (c) { return c.charCodeAt(0); }));
    } catch (e) { return text; }
  }

  // What a player page URL points to: {id}, {choices: [entry]} for a shared name, or {} if nothing matches.
  function resolvePlayer(index, id, name) {
    if (index.some(function (e) { return e.id === id; })) return { id: id };
    var found = idsByName(index, name);
    if (!found.length) found = idsByName(index, ungarble(String(name || "")));
    if (found.length > 1) return { choices: found };
    return found.length ? { id: found[0].id } : {};
  }

  // Team and seasons for each entry, to tell same-named players apart: {id: note}.
  function playerNotes(entries) {
    var notes = Object.create(null), count = Object.create(null);
    entries.forEach(function (e) {
      var note = teamName(e.team) + " · " + e.seasons.join(", ");
      notes[e.id] = note;
      count[norm(e.name) + "|" + note] = (count[norm(e.name) + "|" + note] || 0) + 1;
    });
    entries.forEach(function (e) {
      if (count[norm(e.name) + "|" + notes[e.id]] > 1) notes[e.id] += " · ID " + e.id;
    });
    return notes;
  }

  // Players whose name contains the text, shortest first, for "did you mean" lists.
  // `note` is empty unless another player has the same name.
  function suggestPlayers(index, query, limit) {
    var q = norm(query || "");
    if (!q) return [];
    var shared = Object.create(null), notes = playerNotes(index);
    index.forEach(function (e) { var k = norm(e.name); shared[k] = (shared[k] || 0) + 1; });
    return index
      .filter(function (e) { return e.names.some(function (n) { return norm(n).indexOf(q) !== -1; }); })
      .sort(function (a, b) { return a.name.length - b.name.length || a.name.localeCompare(b.name) || a.id.localeCompare(b.id); })
      .slice(0, limit || 8)
      .map(function (e) { return { id: e.id, name: e.name, note: shared[norm(e.name)] > 1 ? notes[e.id] : "" }; });
  }

  function playerHref(id, season) {
    return "player.html?id=" + encodeURIComponent(id) + (season ? "&season=" + season : "");
  }

  // A season from a URL: a whole year inside the data range, else the fallback (usually the latest season).
  function cleanSeason(value, latest, fallback) {
    var n = Number(value);
    return Number.isInteger(n) && n >= FIRST_SEASON && n <= latest ? n : fallback;
  }

  // Own keys only, so ?sort=constructor or __proto__ never counts as a column.
  function hasKey(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  // A real team code (the 15 current teams); anything else is null.
  function teamByCode(code) {
    var c = String(code || "").toUpperCase();
    for (var i = 0; i < TEAMS.length; i++) if (TEAMS[i].code === c) return TEAMS[i];
    return null;
  }

  function initials(name) {
    var parts = String(name).replace(/[^A-Za-z\u00C0-\u024F\s'-]/g, "").split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  }

  var api = {
    TEAMS: TEAMS, METRICS: METRICS, MINUTES_PER_TEAM_GAME: MINUTES_PER_TEAM_GAME, FIRST_SEASON: FIRST_SEASON,
    teamName: teamName, posName: posName, median: median, teamGames: teamGames, leagueGames: leagueGames,
    minMinutes: minMinutes, joinSeason: joinSeason, joinStints: joinStints, rosterRows: rosterRows, topBy: topBy,
    qualified: qualified, leagueStats: leagueStats, rankOf: rankOf, findPlayer: findPlayer, suggestNames: suggestNames,
    OLD_NAMES: OLD_NAMES, playerIndex: playerIndex, findById: findById, idsByName: idsByName, resolvePlayer: resolvePlayer,
    playerNotes: playerNotes, suggestPlayers: suggestPlayers, playerHref: playerHref,
    teamByCode: teamByCode, cleanSeason: cleanSeason, hasKey: hasKey, initials: initials,
    norm: norm, filterRows: filterRows, sortRows: sortRows, defaultDir: defaultDir
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------- browser only (needs Site from site.js) ---------- */

  // Load one season: metrics joined with team, games and minutes from the cleaned totals.
  function loadSeason(year) {
    return Promise.all([
      Site.loadCSV("data/Metrics/" + year + "Metrics.csv"),
      Site.loadCSV("data/Cleaned/" + year + "Data.csv")
    ]).then(function (r) {
      var rows = joinSeason(r[0].rows, r[1].rows);
      return { season: year, rows: rows, games: leagueGames(rows) };
    });
  }

  // One season's per-team rows (traded players split by team) for roster pages.
  function loadTeamSeason(year) {
    return Promise.all([
      Site.loadCSV("data/Metrics/" + year + "TeamMetrics.csv"),
      Site.loadCSV("data/Cleaned/" + year + "TeamData.csv")
    ]).then(function (r) { return { season: year, rows: joinStints(r[0].rows, r[1].rows) }; });
  }

  // The newest season that has data files, trying this year first and stepping back.
  function loadLatestSeason() {
    var year = new Date().getFullYear();
    function attempt(y) {
      if (y < FIRST_SEASON) return Promise.reject(new Error("No season data found."));
      return loadSeason(y).catch(function (e) {
        // Step back only when this year's file does not exist yet; a network or server error should show as an error.
        if (/HTTP 404/.test(String(e && e.message))) return attempt(y - 1);
        throw e;
      });
    }
    return attempt(year);
  }

  function seasonList(latest) {
    var out = [];
    for (var y = latest; y >= FIRST_SEASON; y--) out.push(y);
    return out;
  }

  root.Data = Object.assign({}, api, { loadSeason: loadSeason, loadTeamSeason: loadTeamSeason, loadLatestSeason: loadLatestSeason, seasonList: seasonList });
})(typeof window !== "undefined" ? window : globalThis);
