/* Home page: season leaderboard, metric switcher, season and team links. */
(function () {
  "use strict";
  var TOP = 10;
  var TITLE = document.title;
  var state = { metric: "WNBAPER", data: null, minMP: 0 };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var label = function (key) { return Data.METRICS.filter(function (m) { return m.key === key; })[0].label; };

  function renderTeams() {
    $("team-grid").innerHTML = Data.TEAMS.map(function (t) {
      return '<a class="team" href="team.html?team=' + t.code + '"><b aria-hidden="true">' + t.code + "</b><span>" +
        esc(t.place) + " <small>" + esc(t.nick) + "</small></span></a>";
    }).join("");
  }

  function renderButtons() {
    $("metric-buttons").innerHTML = Data.METRICS.map(function (m) {
      return '<button type="button" data-metric="' + m.key + '" aria-pressed="' + (m.key === state.metric) + '">' + m.label + "</button>";
    }).join("");
  }

  function renderBoard(announce) {
    var d = state.data, top = Data.topBy(d.rows, state.metric, TOP, state.minMP);
    if (!top.length) {
      Site.showStatus($("board-body"), "No players meet the minutes minimum yet. Check back after more games.", false);
      return;
    }
    var max = top[0][state.metric];
    $("board-body").innerHTML = '<ol class="rows" role="list">' + top.map(function (p, i) {
      var pct = Math.max(4, p[state.metric] / max * 100).toFixed(1);
      var href = Data.playerHref(p.PlayerID, d.season);
      return '<li><span class="rk" aria-hidden="true">' + (i + 1) + '</span><div class="nm"><a href="' + href + '">' + esc(p.Player) +
        "</a><small>" + esc(Data.teamName(p.Team)) + " · " + esc(Data.posName(p.Pos)) + '</small><div class="bar" aria-hidden="true"><i style="width:' + pct +
        '%"></i></div></div><span class="val">' + p[state.metric].toFixed(1) + "</span></li>";
    }).join("") + "</ol>";
    $("board-title").textContent = d.season + " leaders by " + label(state.metric);
    if (announce) Site.announce("Top " + top.length + " by " + label(state.metric) + ". " + top[0].Player + " leads with " + top[0][state.metric].toFixed(1) + ".");
  }

  function renderNote() {
    var d = state.data;
    $("board-note").innerHTML = "Minimum " + state.minMP + " minutes: 7 for each of the " + d.games + " games each team has played so far.";
  }

  function renderSeasons(latest) {
    $("seasons").innerHTML = Data.seasonList(latest).map(function (y, i) {
      return '<a class="chip' + (i === 0 ? " on" : "") + '" href="players.html?season=' + y + '"' + (i === 0 ? ' aria-label="' + y + ', current season"' : "") + ">" + y + "</a>";
    }).join("");
  }

  function load() {
    document.title = TITLE;   // a retry must not keep the last failure's title
    Site.showStatus($("board-body"), "Loading the leaders…", false);
    Data.loadLatestSeason().then(function (d) {
      state.data = d;
      state.minMP = Data.minMinutes(d.rows);
      renderButtons();
      renderBoard(false);
      renderNote();
      renderSeasons(d.season);
      $("browse").textContent = "Browse " + d.season + " players";
      $("browse").href = "players.html?season=" + d.season;
      $("full-table").href = "players.html?season=" + d.season;
      Site.updatedLabel().then(function (t) { if (t) $("board-note").insertAdjacentHTML("beforeend", ' <span class="updated">' + esc(t) + "</span>"); });
    }).catch(function (e) {
      document.title = "Leaders could not be loaded | WNBA Player Rating";
      Site.showStatus($("board-body"), "The leaders could not be loaded. Check your connection and try again. (" + e.message + ")", true);
      var retry = document.createElement("button");
      retry.type = "button"; retry.className = "btn ghost"; retry.textContent = "Try again";
      retry.addEventListener("click", load);
      $("board-body").appendChild(retry);
      $("seasons").innerHTML = '<p class="status" style="padding:0">Seasons could not be loaded.</p>';
    });
  }

  renderTeams();
  $("metric-buttons").addEventListener("click", function (e) {
    var key = e.target.getAttribute && e.target.getAttribute("data-metric");
    if (!key || !state.data) return;
    state.metric = key;
    Array.prototype.forEach.call($("metric-buttons").children, function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-metric") === key));
    });
    renderBoard(true);
  });
  load();
})();
