/* Team page: roster ranked by WNBA PER for one season, with team and season switchers. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var params = new URLSearchParams(location.search);
  var team = Data.teamByCode(params.get("team"));
  var wantSeason = params.get("season");
  var fmt = function (v) { return typeof v === "number" ? v.toFixed(1) : "–"; };
  var COLS = [
    { key: "rk", label: "#", sr: "Rank on team", cls: "c-rk" }, { key: "Player", label: "Player", cls: "c-pl txt" },
    { key: "Pos", label: "Pos", sr: "Position", cls: "txt" }, { key: "G", label: "G", sr: "Games played" },
    { key: "MPG", label: "MPG", sr: "Minutes per game" }, { key: "PPG", label: "PPG", sr: "Points per game" },
    { key: "RPG", label: "RPG", sr: "Rebounds per game" }, { key: "APG", label: "APG", sr: "Assists per game" },
    { key: "WinScore", label: "Win Score" }, { key: "Efficiency", label: "Efficiency" },
    { key: "NBAPER", label: "NBA PER" }, { key: "WNBAPER", label: "WNBA PER", cls: "main" }
  ];
  var LABEL = {}; COLS.forEach(function (c) { LABEL[c.key] = c.sr || c.label; });
  var sort = Data.hasKey(LABEL, params.get("sort")) && params.get("sort") !== "rk" ? params.get("sort") : "WNBAPER";
  var dir = params.get("dir") === "asc" || params.get("dir") === "desc" ? params.get("dir") : Data.defaultDir(sort);
  var state = { season: 0, latest: 0, data: null, stints: null };

  function teamPicker(current) {
    return '<section aria-labelledby="h-pick"><h2 id="h-pick" class="sr-only">Choose a team</h2><div class="teams">' + Data.TEAMS.map(function (t) {
      var on = current && t.code === current.code;
      return '<a class="team' + (on ? " on" : "") + '" href="team.html?team=' + t.code + (state.season ? "&season=" + state.season : "") + '"' + (on ? ' aria-current="page"' : "") + '><b aria-hidden="true">' + t.code + "</b><span><strong>" + esc(t.place) + "</strong><small>" + esc(t.nick) + "</small></span></a>";
    }).join("") + "</div></section>";
  }

  function chooseState() {
    document.title = (params.get("team") ? "Team not found" : "Teams") + " | WNBA Player Rating";
    $("page-title").textContent = params.get("team") ? "We could not find that team" : "Teams";
    $("subtitle").textContent = params.get("team") ? "“" + params.get("team") + "” is not a current team code. Pick one below." : "Pick a team to see its roster ranked by WNBA PER.";
    if (params.get("team")) Site.announce("Team not found. Pick one from the list.");
    $("avatar").textContent = "–"; $("stats").innerHTML = "";
    $("body").innerHTML = '<div style="margin:26px 0 56px">' + teamPicker(null) + "</div>";
  }

  // Roster = per-team rows, so traded players show only what they earned with this team.
  // The minimum minutes is the league rule (7 per team game); each row is judged on its own team minutes.
  function rowsFor() {
    return Data.rosterRows(state.stints.rows, team.code, Data.minMinutes(state.data.rows, 1), sort, dir);
  }

  function headerHTML() {
    return "<thead><tr>" + COLS.map(function (c) {
      var cls = c.cls ? ' class="' + c.cls + '"' : "";
      if (c.key === "rk") return "<th" + cls + ' scope="col"><span aria-hidden="true">#</span><span class="sr-only">Row</span></th>';
      var a = sort === c.key ? ' aria-sort="' + (dir === "asc" ? "ascending" : "descending") + '"' : "";
      var nm = c.sr ? c.label + '<span class="sr-only"> (' + c.sr.toLowerCase() + ")</span>" : c.label;
      return "<th" + cls + ' scope="col"' + a + '><button type="button" data-sort="' + c.key + '">' + nm + "</button></th>";
    }).join("") + "</tr></thead>";
  }

  function render(msg) {
    var d = state.data, minMP = Data.minMinutes(d.rows, 1), rows = rowsFor(), rank = 0;
    var full = team.place + " " + team.nick;
    document.title = full + " " + state.season + " roster | WNBA Player Rating";
    $("page-title").textContent = full;
    $("avatar").textContent = team.code;
    var best = Data.topBy(rows.slice(), "WNBAPER", 1, minMP)[0];
    var partials = rows.filter(function (r) { return r.Partial; }).length;
    $("subtitle").textContent = state.season + " season · " + rows.length + " players" + (partials ? " (" + partials + " with partial seasons)" : "") + (state.season === state.latest ? " · ratings update as games are played" : "");
    $("stats").innerHTML = best
      ? '<div class="stat"><b>' + fmt(best.WNBAPER) + '</b><span>Top WNBA PER · <a class="tl" href="' + Data.playerHref(best.PlayerID, state.season) + '">' + esc(best.Player) + "</a>" + (best.Partial ? " (partial season; player page shows the full season)" : "") + "</span></div>"
      : "";
    var seasons = Data.seasonList(state.latest).map(function (y) {
      var on = y === state.season;
      return '<a class="chip' + (on ? " on" : "") + '" href="team.html?team=' + team.code + "&season=" + y + '"' + (on ? ' aria-current="page"' : "") + ">" + y + "</a>";
    }).join("");
    var body;
    if (!rows.length) {
      body = '<div class="status"><p>' + esc(full) + " have no players in the " + state.season + " data. Try another season or team.</p></div>";
    } else {
      body = '<div class="tablewrap" id="scroller" tabindex="0" role="region" aria-label="' + esc(full) + ' roster table. Scrolls sideways on small screens."><table class="roster"><caption class="sr-only">' +
        esc(full + " " + state.season + " roster, sorted by " + LABEL[sort] + ", " + (dir === "asc" ? "ascending" : "descending") + ".") + "</caption>" + headerHTML() + "<tbody>" +
        rows.map(function (r) {
          var low = r.MP < minMP;
          return "<tr" + (low ? ' class="low"' : "") + '><td class="c-rk">' + (low ? "–" : ++rank) + '</td><td class="c-pl txt"><a href="' + Data.playerHref(r.PlayerID, state.season) + '">' + esc(r.Player) + "</a>" +
            (r.Partial ? '<span class="partial">partial season · ' + r.MP.toLocaleString("en-US") + " min with " + team.code + "</span>" : "") +
            (low ? '<span class="sr-only"> (under the minimum minutes)</span>' : "") + '</td><td class="txt"><span aria-hidden="true">' + esc(r.Pos) + '</span><span class="sr-only">' + esc(Data.posName(r.Pos)) + "</span></td><td>" + r.G + "</td><td>" + fmt(r.MPG) + "</td><td>" + fmt(r.PPG) + "</td><td>" + fmt(r.RPG) + "</td><td>" + fmt(r.APG) +
            '</td><td class="m">' + fmt(r.WinScore) + '</td><td class="m">' + fmt(r.Efficiency) + '</td><td class="m">' + fmt(r.NBAPER) + '</td><td class="m main">' + fmt(r.WNBAPER) + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        '<p class="note"><span>Players traded during the season are listed on every team they played for, marked "partial season", with only the games, minutes and ratings they earned with that team. In the <a href="players.html?season=' + state.season + '&team=TOT">player table</a> and the league rankings they appear once, under "Multiple teams", with full-season totals.</span><span>Muted rows are listed last and have fewer than ' + minMP + " minutes with this team (the league minimum, 7 for each of the " + d.games + ' games teams played). Their per-minute ratings are noisy.</span><span><a href="players.html?season=' + state.season + "&team=" + team.code + '">Filter this team in the full player table</a></span></p>';
    }
    var scrolled = $("scroller"), left = scrolled ? scrolled.scrollLeft : 0;
    $("body").innerHTML = '<nav class="seasons" aria-label="Season" style="margin-top:22px">' + seasons + "</nav><div style=\"margin-top:18px\">" + body + "</div>" +
      '<h2 class="subhead">Other teams</h2>' + teamPicker(team) + '<div style="height:56px"></div>';
    if ($("scroller")) $("scroller").scrollLeft = left;
    history.replaceState(null, "", "?" + new URLSearchParams(Object.assign({ team: team.code, season: state.season }, sort !== "WNBAPER" || dir !== "desc" ? { sort: sort, dir: dir } : {})).toString());
    Site.announce(msg || (full + " " + state.season + " roster loaded, " + rows.length + " players."));
  }

  $("body").addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-sort]");
    if (!b) return;
    var key = b.getAttribute("data-sort");
    if (sort === key) dir = dir === "asc" ? "desc" : "asc"; else { sort = key; dir = Data.defaultDir(key); }
    render("Sorted by " + LABEL[key] + ", " + (dir === "asc" ? "ascending" : "descending") + ".");
    var nb = document.querySelector('button[data-sort="' + key + '"]'); if (nb) nb.focus();
  });

  Data.loadLatestSeason().then(function (latest) {
    state.latest = latest.season;
    var y = Data.cleanSeason(wantSeason, latest.season, latest.season);
    state.season = y;
    if (!team) return chooseState();
    return Promise.all([y === latest.season ? Promise.resolve(latest) : Data.loadSeason(y), Data.loadTeamSeason(y)])
      .then(function (r) { state.data = r[0]; state.stints = r[1]; render(); });
  }).catch(function (e) {
    document.title = "Team data could not be loaded | WNBA Player Rating";
    $("subtitle").textContent = "Something went wrong.";
    Site.showStatus($("body"), "The team data could not be loaded. (" + e.message + ")", true);
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost"; b.textContent = "Try again";
    b.addEventListener("click", function () { location.reload(); });
    $("body").appendChild(b);
  });
})();
