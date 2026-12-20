# Testing with a screen reader (VoiceOver on Mac)

Automated checks catch about a third of accessibility problems. This is the other part: listening to the site. It takes about 15 minutes. You don't need to be good at VoiceOver for it.

Use Safari. Run the site locally (`python3 -m http.server`, then open http://localhost:8000) or use the live site.

## Quick VoiceOver basics

- Turn it on and off with Command + F5. A short tutorial starts the first time.
- "VO" below means the Control and Option keys held together.
- Next item: VO + Right arrow. Previous: VO + Left arrow.
- Click something: VO + Space.
- Open the Rotor (a list of headings, links, landmarks and form controls): VO + U. Use the Left and Right arrows to switch lists, Up and Down to pick, Return to jump.
- Inside a table, VO + Command + Right/Left/Up/Down arrows moves by cell, and VO reads the column header as you go.
- To stop VoiceOver talking, press Control.

For each step, write what VoiceOver said if it was different from what is described, confused you, or said nothing. "Fine" is a good answer.

## 1. Home page (`index.html`)

1. Load the page. It should read the page title: "WNBA Player Rating: ratings for every player".
2. Press Tab once. It should say "Skip to content, link". Press Return. Focus should move to the main content.
3. Open the Rotor, go to Landmarks. You should see a banner, "Primary" navigation, main, sections, "Seasons" and "Teams" navigation, and a footer.
4. Open the Rotor, go to Headings. The first is "Rate every player in the W." (level 1). Then "2026 leaders by WNBA PER", "Four ratings, one scoreboard", and so on.
5. Go to the four buttons (WNBA PER, NBA PER, Win Score, Efficiency). Each should be announced as a button, and the selected one as "pressed" or "on". Press VO + Space on NBA PER. The leaders list should change, and you should hear that it changed or be able to tell by reading the list.
6. Find a "Show the formula" item. It should say it is collapsed. Open it with VO + Space. It should say expanded and read the formula.

## 2. Player ratings table (`players.html`)

1. Load the page. Title: "2026 WNBA player ratings | WNBA Player Rating". After the table loads you should hear "Showing 152 of 238 players."
2. Tab to the Season, Team, Minimum minutes and "Find a player" controls. Each should be read with its label.
3. **Team filter by keyboard (not tested by the automated checks).** On the Team control, press VO + Space to open the list, use the Down arrow to pick a team, then Return. You should hear something like "Showing 9 of 157 players." and the table should change. Write down what you heard.
4. Type "wil" into "Find a player". You should hear "Showing 6 of 238 players." (or similar). Clear it. Type "zzzz". You should hear "Showing 0 of 238 players." and be able to find the "No players match" message.
5. Go to the table. It should be announced as a region ("Player ratings table. Scrolls sideways on small screens."), then a table with a caption like "2026 WNBA player ratings, 152 players, sorted by WNBA PER, descending."
6. Move across the header row. Column names should be spelled out: "G (games played)", "MPG (minutes per game)", and so on. The first column should be "Row", not "number sign".
7. Move into a data cell with VO + Command + arrows. VoiceOver should say the column header with the value.
8. Go to a column header button, for example "Player", and press VO + Space. You should hear "Sorted by Player, ascending. Showing ... players." Focus should stay on that button. The header should be described as sorted.

## 3. Player page (`player.html?name=A'ja Wilson`)

1. Title: "A'ja Wilson ratings | WNBA Player Rating". After load you should hear "A'ja Wilson, 2026 season loaded."
2. Headings in the Rotor: "A'ja Wilson" (1), "WNBA PER by season", "2026 ratings versus the league", "All seasons".
3. Open the Season navigation. The current season link should say "current page".
4. The chart should be one item with a name and a text version, something like "2023: 35.0, 2024: 38.6 ..." You should not hear a stream of unlabeled graphic parts.
5. In "ratings versus the league", each row should be read once, like "WNBA PER 37.2, league average 14.4, rank 1 of 152". If a row is read twice, or the bar is read as something odd, write it down.
6. Go to the "All seasons" table. It should have a caption and spelled-out column names.
7. Find a team link. It should say the full team name ("Las Vegas Aces") and not just "LVA".

## 4. Team page (`team.html?team=LVA`)

1. Title: "Las Vegas Aces 2026 roster | WNBA Player Rating". After load: "Las Vegas Aces 2026 roster loaded, 15 players."
2. Headings: "Las Vegas Aces" (1), "Other teams", "Choose a team".
3. The roster table should work like the players table: caption, spelled-out headers, sort buttons.
4. Try `team.html?team=XXX`. Title "Team not found | WNBA Player Rating", heading "We could not find that team". You should be able to find the list of teams to pick from.

## What to send back

For each step: "fine", or what VoiceOver said. Anything that confused you counts, even if you can't say why. Steps that need a fix go into the plan as tasks. Anything we decide not to fix gets written down under "Known gaps" in [the accessibility plan](plans/accessibility.md).
