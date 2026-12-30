/* Player page: one player's ratings, rank, league comparison and every season. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var params = new URLSearchParams(location.search);
  var wantId = (params.get("id") || "").trim();
  var name = (params.get("name") || "").trim();
  var wantSeason = Data.cleanSeason(params.get("season"), 9999, 0);
  var fmt = function (v, d) { return typeof v === "number" ? v.toFixed(d == null ? 1 : d) : "–"; };

  function teamLink(code) {
    if (code === "TOT") return "Multiple teams";
    var t = Data.teamByCode(code);
    return t ? '<a class="tl" href="team.html?team=' + t.code + '">' + esc(t.place + " " + t.nick) + "</a>" : esc(code);
  }
  function teamCell(code, season) {
    if (code === "TOT") return "Multiple teams";
    var t = Data.teamByCode(code);
    return t ? '<a href="team.html?team=' + t.code + "&season=" + season + '"><span aria-hidden="true">' + t.code + '</span><span class="sr-only">' + esc(t.place + " " + t.nick) + "</span></a>" : esc(code);
  }

  function playerLink(entry, note, season) {
    return '<li><a href="' + Data.playerHref(entry.id, season) + '">' + esc(entry.name) + (note ? " (" + esc(note) + ")" : "") + "</a></li>";
  }

  function emptyState(index) {
    var said = name ? "No player named “" + name + "”" : wantId ? "No player matches that link" : "Find a player";
    document.title = "Player not found | WNBA Player Rating";
    $("page-title").textContent = said;
    $("subtitle").textContent = name ? "Names must match the data. Try part of a name." : "Search by name to find a player.";
    $("avatar").textContent = "?";
    $("stats").innerHTML = "";
    var sugg = Data.suggestPlayers(index, name, 8);
    var list = sugg.length ? "<p>Did you mean:</p><ul class=\"sugg\">" + sugg.map(function (p) { return playerLink(p, p.note); }).join("") + "</ul>"
      : name ? "<p>No names contain that text.</p>" : "";
    $("body").innerHTML = '<div class="panel empty"><h2>We could not find that player</h2>' + list +
      '<form action="players.html" method="get" class="controls"><div class="field grow"><label for="f-q">Search all players</label><input id="f-q" name="q" type="search" value="' + esc(name) + '" autocomplete="off"></div>' +
      '<button class="btn primary" type="submit">Search</button></form>' +
      '<p><a href="players.html">Browse the full player table</a></p></div>';
    if (name || wantId) Site.announce(name ? "No player named " + name + " was found." : said + ".");
  }

  // More than one player has this name: say so and let the reader pick.
  function chooseState(choices, shared) {
    var notes = Data.playerNotes(choices);
    document.title = "Players named " + shared + " | WNBA Player Rating";
    $("page-title").textContent = "More than one player is named “" + shared + "”";
    $("subtitle").textContent = "Pick the player you meant.";
    $("avatar").textContent = "?";
    $("stats").innerHTML = "";
    $("body").innerHTML = '<div class="panel empty"><h2>Choose a player</h2><ul class="sugg">' +
      choices.map(function (p) { return playerLink(p, notes[p.id], wantSeason); }).join("") +
      '</ul><p><a href="players.html">Browse the full player table</a></p></div>';
    Site.announce(choices.length + " players are named " + shared + ". Pick one from the list.");
  }

  function chartSVG(pts, current) {
    var W = 560, H = 220, L = 44, R = 20, T = 28, B = 36;
    var vals = pts.map(function (p) { return p.v; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (lo === hi) { lo -= 5; hi += 5; }
    var pad = (hi - lo) * 0.2; lo -= pad; hi += pad;
    var x = function (i) { return pts.length === 1 ? (L + (W - L - R) / 2) : L + i * (W - L - R) / (pts.length - 1); };
    var y = function (v) { return T + (hi - v) * (H - T - B) / (hi - lo); };
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(p.v).toFixed(1); }).join(" ");
    var out = '<svg viewBox="0 0 ' + W + " " + H + '" class="chart" role="img" aria-labelledby="chart-t chart-d"><title id="chart-t">WNBA PER by season</title>' +
      '<desc id="chart-d">' + esc(pts.map(function (p) { return p.season + ": " + fmt(p.v); }).join(", ")) + ". The same numbers are in the table below.</desc>";
    out += '<line x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - R) + '" y2="' + (H - B) + '" class="axis"/>';
    if (pts.length > 1) out += '<path d="' + line + '" class="ln"/>';
    pts.forEach(function (p, i) {
      var cur = p.season === current;
      out += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (cur ? 8 : 5) + '" class="pt' + (cur ? " cur" : "") + '"/>';
      out += '<text x="' + x(i).toFixed(1) + '" y="' + (y(p.v) - 14).toFixed(1) + '" text-anchor="middle" class="val">' + fmt(p.v) + "</text>";
      out += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" class="yr' + (cur ? " cur" : "") + '">' + p.season + "</text>";
    });
    return out + "</svg>";
  }

  function render(player, seasons, current) {
    var cur = seasons.filter(function (s) { return s.season === current; })[0];
    var row = cur.row, d = cur.data, minMP = cur.minMP;
    var rk = Data.rankOf(d.rows, row, "WNBAPER", minMP);
    var nq = Data.leagueStats(d.rows, "WNBAPER", minMP).n;
    // one name everywhere on the page: the newest spelling, whichever season is shown
    var fullName = player.name;
    document.title = fullName + " ratings | WNBA Player Rating";
    $("page-title").textContent = fullName;
    $("avatar").textContent = Data.initials(fullName);
    var team = row.Team === "TOT" ? "Multiple teams" : teamLink(row.Team);
    $("subtitle").innerHTML = esc(Data.posName(row.Pos)) + " · " + team + " · " + current + " season · " + row.G + " games, " + row.MP.toLocaleString("en-US") + " minutes";
    $("stats").innerHTML =
      '<div class="stat"><b>' + fmt(row.WNBAPER) + "</b><span>WNBA PER · " + (rk ? "rank " + rk + " of " + nq : "not ranked (under " + minMP + " minutes)") + "</span></div>" +
      '<div class="stat"><b>' + fmt(row.PPG) + "</b><span>Points per game</span></div>" +
      '<div class="stat"><b>' + fmt(row.RPG) + "</b><span>Rebounds per game</span></div>";

    var chips = seasons.map(function (s) {
      var on = s.season === current;
      return '<a class="chip' + (on ? " on" : "") + '" href="' + Data.playerHref(player.id, s.season) + '"' + (on ? ' aria-current="page"' : "") + ">" + s.season + "</a>";
    }).join("");

    var bars = Data.METRICS.map(function (m) {
      var st = Data.leagueStats(d.rows, m.key, minMP), v = row[m.key];
      var scale = Math.max(st.max || 0, typeof v === "number" ? v : 0);
      var pct = typeof v === "number" && scale > 0 ? Math.max(0, v) / scale * 100 : 0;
      var avg = st.avg != null && scale > 0 ? Math.max(0, st.avg) / scale * 100 : 0;
      var r = Data.rankOf(d.rows, row, m.key, minMP);
      return '<div class="mrow"><span>' + m.label + '</span><div class="track" aria-hidden="true"><i style="width:' + pct.toFixed(1) + '%"></i><u style="left:' + avg.toFixed(1) + '%"></u></div><b>' + fmt(v) + "</b>" +
        '<span class="sr-only">' + m.label + " " + fmt(v) + ", league average " + fmt(st.avg) + (r ? ", rank " + r + " of " + st.n : ", not ranked") + "</span></div>" +
        '<p class="mdetail" aria-hidden="true">League average ' + fmt(st.avg) + (r ? " · rank " + r + " of " + st.n : " · not ranked") + "</p>";
    }).join("");

    var pts = seasons.filter(function (s) { return typeof s.row.WNBAPER === "number"; }).map(function (s) { return { season: s.season, v: s.row.WNBAPER }; });
    var trs = seasons.slice().reverse().map(function (s) {
      var r = s.row;
      return "<tr" + (s.season === current ? ' aria-current="true"' : "") + "><td>" + s.season + '</td><td class="txt">' + teamCell(r.Team, s.season) + "</td><td>" + r.G + "</td><td>" + fmt(r.MPG) + "</td><td>" + fmt(r.PPG) + "</td><td>" + fmt(r.RPG) + "</td><td>" + fmt(r.APG) +
        '</td><td class="m">' + fmt(r.WinScore) + '</td><td class="m">' + fmt(r.Efficiency) + '</td><td class="m">' + fmt(r.NBAPER) + '</td><td class="m main">' + fmt(r.WNBAPER) + "</td></tr>";
    }).join("");

    $("body").innerHTML =
      '<nav class="seasons" aria-label="Season" style="margin-top:22px">' + chips + "</nav>" +
      '<div class="grid2"><section class="panel" aria-labelledby="h-chart"><h2 id="h-chart">WNBA PER by season</h2>' + chartSVG(pts, current) +
      '<p class="legend">The large ring marks ' + current + ". Every value is printed on the chart and in the table below.</p></section>" +
      '<section class="panel" aria-labelledby="h-bars"><h2 id="h-bars">' + current + " ratings versus the league</h2>" + bars +
      '<p class="legend">Bars scale to the best qualified player. The vertical line marks the average of players with ' + minMP + " or more minutes.</p></section></div>" +
      '<section class="panel" style="margin:20px 0 56px" aria-labelledby="h-all"><h2 id="h-all">All seasons</h2>' +
      '<div class="tablewrap flat" tabindex="0" role="region" aria-label="All seasons table. Scrolls sideways on small screens."><table class="plain"><caption class="sr-only">' + esc(fullName) + " ratings by season, newest first.</caption>" +
      '<thead><tr><th scope="col">Season</th><th scope="col" class="txt">Team</th><th scope="col">G<span class="sr-only"> (games played)</span></th><th scope="col">MPG<span class="sr-only"> (minutes per game)</span></th><th scope="col">PPG<span class="sr-only"> (points per game)</span></th><th scope="col">RPG<span class="sr-only"> (rebounds per game)</span></th><th scope="col">APG<span class="sr-only"> (assists per game)</span></th><th scope="col">Win Score</th><th scope="col">Efficiency</th><th scope="col">NBA PER</th><th scope="col" class="main">WNBA PER</th></tr></thead><tbody>' + trs + "</tbody></table></div>" +
      (Data.teamByCode(row.Team) ? '<p class="legend"><a href="team.html?team=' + row.Team + "&season=" + current + '">See the full ' + esc(Data.teamName(row.Team)) + " roster for " + current + "</a></p>" : "") + "</section>";
    window.history.replaceState(null, "", Data.playerHref(player.id, current));
    Site.announce(fullName + ", " + current + " season loaded.");
  }

  function start() {
    return Promise.all([Data.loadLatestSeason(), Data.loadNames()]).then(function (first) {
      var latest = first[0], names = first[1];
      var years = Data.seasonList(latest.season);
      return Promise.all(years.map(function (y) {
        if (y === latest.season) return Promise.resolve(latest);
        // a season with no file is skipped; any other failure is shown, since a missing season would hide players
        return Data.loadSeason(y).catch(function (e) {
          if (/HTTP 404/.test(String(e && e.message))) return null;
          throw e;
        });
      })).then(function (all) {
        all = all.filter(Boolean);
        var index = Data.playerIndex(all.map(function (d) { return { season: d.season, rows: d.rows }; }), names);
        var found = Data.resolvePlayer(index, wantId, name);
        if (found.choices) return chooseState(found.choices, found.name);
        if (!found.id) return emptyState(index);
        var player = index.filter(function (e) { return e.id === found.id; })[0];
        var seasons = all.map(function (d) {
          var row = Data.findById(d.rows, found.id);
          return row ? { season: d.season, row: row, data: d, minMP: Data.minMinutes(d.rows, 1) } : null;
        }).filter(Boolean).sort(function (a, b) { return a.season - b.season; });
        var cur = seasons[seasons.length - 1].season;
        if (wantSeason && seasons.some(function (s) { return s.season === wantSeason; })) cur = wantSeason;
        render(player, seasons, cur);
      });
    });
  }

  start().catch(function (e) {
    document.title = "Player data could not be loaded | WNBA Player Rating";
    $("subtitle").textContent = "Something went wrong.";
    Site.showStatus($("body"), "The player data could not be loaded. (" + e.message + ")", true);
    var b = document.createElement("button");
    b.type = "button"; b.className = "btn ghost"; b.textContent = "Try again";
    b.addEventListener("click", function () { location.reload(); });
    $("body").appendChild(b);
  });
})();
