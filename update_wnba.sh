#!/bin/bash
# Refreshes the current season's data and pushes it. Safe to launch from a Stream Deck.

PROJECT="/Users/stephenmonroe/Desktop/Coding/WNBA-Player-Rating"

# Log output for debugging
exec > "/Users/stephenmonroe/Desktop/wnba_update.log" 2>&1
echo "=== WNBA Update started: $(date) ==="

export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:$PATH"
cd "$PROJECT" || exit 1

# Use the project virtualenv so dependencies resolve the same way as in a terminal.
# One-time setup: python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
if [ -x ".venv/bin/python" ]; then
  PY=".venv/bin/python"
else
  echo "No .venv found; falling back to system python3 (run the setup line above)"
  PY="python3"
fi

# Scrape, clean, score and write all outputs for the current season
"$PY" pipeline.py || { echo "pipeline.py failed; not committing"; exit 1; }

# Only publish from main (never commit data onto a feature branch)
BRANCH=$(git branch --show-current)
if [ "$BRANCH" != "main" ]; then
  echo "On branch '$BRANCH', not main; data refreshed but not committed"
  exit 0
fi

# Commit and push only if something changed
git add data
if git diff --cached --quiet; then
  echo "No data changes"
else
  git commit -m "Update $(date)" && git push origin main
fi
echo "=== Done: $(date) ==="
