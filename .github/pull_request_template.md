## What and why

<!-- One or two sentences. Link the issue: Closes #N -->

## Plan

<!-- Link to docs/plans/<feature>.md. Skip only for a one-file fix. -->

## Checklist

Finish every item on the local branch **before** opening this PR, so CI runs once.

- [ ] Plan linked above (or this is a one-file fix)
- [ ] Old vs new output compared (for rewrites and refactors; write "n/a" otherwise and say why)
- [ ] Edge cases tested: dates (season boundaries, January to April), accents and non-ASCII names, empty data
- [ ] No stray files: no `.DS_Store`, no data files the pipeline does not produce (`python check_repo_files.py` passes)
- [ ] Independent review done on the branch, and its findings fixed

## How it was tested

<!-- Commands run and what they showed. -->

## Known gaps

<!-- Anything left open, or "none". -->
