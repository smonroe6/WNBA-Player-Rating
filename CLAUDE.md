# Working on this repo

## Git workflow

1. Before starting, check for uncommitted work (`git status`) and pull the latest `main`. If there is uncommitted work you didn't make, stop and ask.
2. Make changes on a branch, never on `main`. Branch names are in [CONTRIBUTING.md](CONTRIBUTING.md#make-a-change).
3. When finished, run every check in [pr-checks.yml](.github/workflows/pr-checks.yml), including the data rebuild and the browser checks. [CONTRIBUTING.md](CONTRIBUTING.md#checks-to-run-first) explains how to run most of them locally.
4. Commit to the branch. Before pushing, review the full diff against `main`, get an independent review, and fix what they find. Then push and open a pull request.

Never force push.
