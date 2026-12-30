/* Players page: one season's table with sort, search, team and minutes filters. */
(function () {
  "use strict";

  var COLS = [
    { key: "rk", label: "#", sr: "Row", cls: "c-rk" },
    { key: "Player", label: "Player", cls: "c-pl txt" },
    { key: "Pos", label: "Pos", sr: "Position", cls: "txt" },
    { key: "Team", label: "Team", cls: "txt" },
    { key: "G", label: "G", sr: "Games played" },
    { key: "MPG", label: "MPG", sr: "Minutes per game" },
    { key: "PPG", label: "PPG", sr: "Points per game" },
    { key: "RPG", label: "RPG", sr: "Rebounds per game" },
    { key: "APG", label: "APG", sr: "Assists per game" },
    { key: "WinScore", label: "Win Score" },
    { key: "Efficiency", label: "Efficiency" },
    { key: "NBAPER", label: "NBA PER" },
    { key: "WNBAPER", label: "WNBA PER", cls: "main" }
  ];
  var LABEL = {}; COLS.forEach(function (c) { LABEL[c.key] = (c.sr || c.label); });
  var MIN_OPTIONS = [{ v: "qualified", share: 1 }, { v: "half", share: 0.5 }, { v: "all", share: 0 }];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var params = new URLSearchParams(location.search);

  var TITLE = document.title;
  var state = {
    season: params.get("season"), latest: 0, data: null, names: null,
    team: params.get("team") || "all", min: params.get("min") || "qualified", query: params.get("q") || "",
    sort: params.get("sort") || "WNBAPER", dir: params.get("dir") || "desc"
  };
  if (!Data.hasKey(LABEL, state.sort) || state.sort === "rk") { state.sort = "WNBAPER"; state.dir = "desc"; }
  if (state.dir !== "asc" && state.dir !== "desc") state.dir = Data.defaultDir(state.sort);
  if (!MIN_OPTIONS.some(function (o) { return o.v === state.min; })) state.min = "qualified";

  function share() { return MIN_OPTIONS.filter(function (o) { return o.v === state.min; })[0].share; }
  function minMP() { return Data.minMinutes(state.data.rows, share()); }

  function syncUrl() {
    var p = new URLSearchParams();
    p.set("season", state.season);
    if (state.team !== "all") p.set("team", state.team);
    if (state.min !== "qualified") p.set("min", state.min);
    if (state.query) p.set("q", state.query);
    if (state.sort !== "WNBAPER" || state.dir !== "desc") { p.set("sort", state.sort); p.set("dir", state.dir); }
    history.replaceState(null, "", "?" + p.toString());
  }

  function fmt(v, digits) { return typeof v === "number" ? v.toFixed(digits) : "–"; }
  function dual(visible, full) { return '<span aria-hidden="true">' + esc(visible) + '</span><span class="sr-only">' + esc(full) + "</span>"; }

  function visibleRows() {
    var rows = Data.filterRows(state.data.rows, { team: state.team, minMP: minMP(), query: state.query, names: state.names });
    return Data.sortRows(rows, state.sort, state.dir);
  }

  function headerHTML() {
    return "<thead><tr>" + COLS.map(function (c) {
      var cls = c.cls ? ' class="' + c.cls + '"' : "";
      if (c.key === "rk") return "<th" + cls + ' scope="col"><span aria-hidden="true">#</span><span class="sr-only">Row</span></th>';
      var sorted = state.sort === c.key ? ' aria-sort="' + (state.dir === "asc" ? "ascending" : "descending") + '"' : "";
      var name = c.sr ? c.label + '<span class="sr-only"> (' + c.sr.toLowerCase() + ")</span>" : c.label;
      return "<th" + cls + ' scope="col"' + sorted + '><button type="button" data-sort="' + c.key + '">' + name + "</button></th>";
    }).join("") + "</tr></thead>";
  }

  function rowHTML(r, i) {
    var href = Data.playerHref(r.PlayerID, state.season);
    var team = r.Team === "TOT" ? dual("TOT", "Multiple teams")
      : '<a href="team.html?team=' + esc(r.Team) + '">' + dual(r.Team, Data.teamName(r.Team)) + "</a>";
    return "<tr><td class=\"c-rk\">" + (i + 1) + '</td><td class="c-pl txt"><a href="' + href + '">' + esc(r.Player) + '</a></td><td class="txt">' +
      dual(r.Pos, Data.posName(r.Pos)) + '</td><td class="txt">' + team + "</td><td>" + r.G + "</td><td>" + fmt(r.MPG, 1) + "</td><td>" + fmt(r.PPG, 1) +
      "</td><td>" + fmt(r.RPG, 1) + "</td><td>" + fmt(r.APG, 1) + '</td><td class="m">' + fmt(r.WinScore, 1) + '</td><td class="m">' + fmt(r.Efficiency, 1) +
      '</td><td class="m">' + fmt(r.NBAPER, 1) + '</td><td class="m main">' + fmt(r.WNBAPER, 1) + "</td></tr>";
  }

  function captionText(n) {
    return state.season + " WNBA player ratings, " + n + " players, sorted by " + LABEL[state.sort] + ", " +
      (state.dir === "asc" ? "ascending" : "descending") + ".";
  }

  function render(announceMsg) {
    if (!state.data) return;   // the start failed and said so; typing in the search box must not add errors
    var rows = visibleRows(), total = state.data.rows.length;
    var counts = "Showing " + rows.length + " of " + total + " players.";
    $("count").textContent = counts;
    $("page-title").textContent = state.season + " player ratings";
    document.title = state.season + " WNBA player ratings | WNBA Player Rating";
    $("subtitle").textContent = state.season === state.latest ? "Current season. Ratings update as games are played." : "Final season ratings.";
    var m = minMP();
    $("min-note").textContent = share() === 0
      ? "Showing everyone, including players with very few minutes. Per-minute ratings are noisy on small samples."
      : "Players need " + m + " or more minutes (" + (share() === 1 ? "7" : "3.5") + " for each of the " + state.data.games + " games teams played) to be shown.";
    if (!rows.length) {
      $("table-area").innerHTML = '<div class="status"><p>No players match. Try a different name, or choose a lower minimum.</p><button type="button" class="btn ghost" id="reset">Reset filters</button></div>';
    } else {
      var scrolled = $("scroller");
      var left = scrolled ? scrolled.scrollLeft : 0;
      $("table-area").innerHTML = '<div class="tablewrap" id="scroller" tabindex="0" role="region" aria-label="Player ratings table. Scrolls sideways on small screens."><table><caption class="sr-only">' +
        esc(captionText(rows.length)) + "</caption>" + headerHTML() + "<tbody>" + rows.map(rowHTML).join("") + "</tbody></table></div>";
      $("scroller").scrollLeft = left;
    }
    syncUrl();
    Site.announce(announceMsg ? announceMsg + " " + counts : counts);
  }

  function fillControls() {
    var d = state.data;
    $("f-season").innerHTML = Data.seasonList(state.latest).map(function (y) {
      return '<option value="' + y + '"' + (y === state.season ? " selected" : "") + ">" + y + "</option>";
    }).join("");
    var teams = ['<option value="all">All teams</option>'].concat(Data.TEAMS.map(function (t) {
      return '<option value="' + t.code + '">' + t.place + " " + t.nick + "</option>";
    })).concat('<option value="TOT">Traded players (multiple teams)</option>');
    $("f-team").innerHTML = teams.join("");
    $("f-team").value = state.team;
    if ($("f-team").value !== state.team) { state.team = "all"; $("f-team").value = "all"; }
    var q = Data.minMinutes(d.rows, 1), h = Data.minMinutes(d.rows, 0.5);
    $("f-min").innerHTML =
      '<option value="qualified">Qualified: ' + q + " minutes or more</option>" +
      '<option value="half">Relaxed: ' + h + " minutes or more</option>" +
      '<option value="all">Everyone</option>';
    $("f-min").value = state.min;
    $("f-q").value = state.query;
  }

  function loadSeason(year, announce) {
    document.title = TITLE;   // another try must not keep the last failure's title while it loads
    $("table-area").innerHTML = '<p class="status">Loading the ' + year + " table…</p>";
    return Data.loadSeason(year).then(function (d) {
      state.season = year; state.data = d;
      fillControls();
      render(announce ? "Loaded the " + year + " season." : "");
    }).catch(function (e) {
      document.title = year + " ratings could not be loaded | WNBA Player Rating";
      var area = $("table-area");
      Site.showStatus(area, "The " + year + " table could not be loaded. (" + e.message + ")", true);
      var a = document.createElement("button");
      a.type = "button"; a.className = "btn ghost"; a.textContent = "Try again";
      a.addEventListener("click", function () { loadSeason(year, false); });
      area.appendChild(a);
      $("subtitle").textContent = "Something went wrong.";
    });
  }

  // Events
  $("table-area").addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("button[data-sort]");
    if (b) {
      var key = b.getAttribute("data-sort");
      if (state.sort === key) state.dir = state.dir === "asc" ? "desc" : "asc";
      else { state.sort = key; state.dir = Data.defaultDir(key); }
      render("Sorted by " + LABEL[key] + ", " + (state.dir === "asc" ? "ascending" : "descending") + ".");
      var nb = document.querySelector('button[data-sort="' + key + '"]'); if (nb) nb.focus();
    } else if (e.target.id === "reset") {
      state.team = "all"; state.min = "qualified"; state.query = "";
      fillControls(); render("Filters reset.");
    }
  });
  $("f-season").addEventListener("change", function () { loadSeason(Number(this.value), true); });
  $("f-team").addEventListener("change", function () { state.team = this.value; render(); });
  $("f-min").addEventListener("change", function () { state.min = this.value; render(); });
  var timer;
  $("f-q").addEventListener("input", function () {
    state.query = this.value;
    window.clearTimeout(timer);
    timer = window.setTimeout(function () { render(); }, 150);
  });

  // Start: the recorded names and the newest season (for the season list), then the season asked for.
  Promise.all([Data.loadLatestSeason(), Data.loadNames()]).then(function (first) {
    var latest = first[0];
    state.names = first[1];
    state.latest = latest.season;
    state.season = Data.cleanSeason(state.season, state.latest, state.latest);
    if (state.season === latest.season) { state.data = latest; fillControls(); render(); }
    else return loadSeason(state.season, false);
  }).catch(function (e) {
    document.title = "Player data could not be loaded | WNBA Player Rating";
    var area = $("table-area");
    Site.showStatus(area, "The player data could not be loaded. (" + e.message + ")", true);
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost"; b.textContent = "Try again";
    b.addEventListener("click", function () { location.reload(); });
    area.appendChild(b);
    $("subtitle").textContent = "Something went wrong.";
  });
})();
