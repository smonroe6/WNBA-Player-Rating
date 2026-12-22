# Contributing

Thanks for looking. This is a small project: a Python pipeline that scrapes WNBA season totals, rates every player four ways, and a static site that shows the results. Fixes and ideas are welcome, including small ones.

By taking part you agree to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Wrong or missing data.** A player on the wrong team, a rating that looks off, a season that won't load. Open an issue with the "Data problem" form and say which player and season.
- **Site bugs and rough edges.** Broken links, layout problems on a phone, anything that is hard to read or hard to use with a keyboard or screen reader. Use the "Accessibility problem" form for the last kind. What is already checked is in [ACCESSIBILITY.md](ACCESSIBILITY.md).
- **Docs.** If a step in the README didn't work for you, that is a bug. Tell me, or fix it.
- **Ideas.** Open an issue first for anything big, like a new metric or a new page. It saves you from building something I'd have to turn down.

Issues labeled `good first issue` are a decent place to start.

## Tracking ideas and improvements

Every planned feature or improvement gets an issue (a typo or other tiny fix can go straight to a pull request). Whether it also goes under [Future Enhancements](README.md#-future-enhancements) in the README depends on whether it is a new feature for people using the site.

| Kind of work | Examples | Open an issue | Add to the README |
|---|---|---|---|
| Something new for people using the site | a new page, graph, stat or way to compare players | Yes | Yes, one line linking the issue |
| Everything else | code cleanup, data structure, testing, automation, accessibility, bugs, polish to existing pages | Yes | No |

If you aren't sure, open the issue and leave the README alone.

When a feature ships, remove its line from Future Enhancements in the same pull request that closes the issue.

## Run it locally

You need Python 3.12 and, for the site tests, Node 22. The `data/` folder is already committed, so the site works without running the pipeline.

```bash
git clone https://github.com/smonroe6/WNBA-Player-Rating.git
cd WNBA-Player-Rating
pip install -r requirements.txt
python3 -m http.server
```

Then open http://localhost:8000. The README's [How to Run](README.md#-how-to-run) covers the pipeline and its options.

## Make a change

1. Branch off an up-to-date `main`. Use `feature/<short-name>` for new things and `fix/<short-name>` for bugs. Don't commit to `main`.
2. Keep each branch to one change. If you spot something unrelated, open a separate issue.
3. For anything bigger than a one-file fix, write a short plan in `docs/plans/` first. Look at an existing one for the shape.
4. Run the checks below before you push.
5. Open a pull request. The [pull request template](.github/pull_request_template.md) has a checklist; fill it in.

## Checks to run first

These are the same checks CI runs on every pull request.

```bash
python3 check_repo_files.py
python3 -m pytest
node --test tests/site/*.test.js
```

If you touched anything in the site, also run the browser checks (needs Node 22.12 or newer and Chrome):

```bash
npm ci
node tests/site/browser_check.js
```

The browser check looks for Chrome in its macOS location. On Linux or Windows, add `--chrome "/path/to/chrome"`.

It checks about 160 pages in four browsers at once and takes a little over a minute on a recent Mac. `--workers N` changes the number; `--workers 1` checks one page at a time, which is easier to follow when something goes wrong.

The browser check also covers accessibility: it fails on missing keyboard focus rings, click targets under 24 pixels, faint form field borders, and pages that scroll sideways at 320 pixels wide. If you change the look of the site, try it with the keyboard and at 200% zoom too. [docs/accessibility-testing.md](docs/accessibility-testing.md) has a short screen reader script.

CI also rebuilds 2023 to 2026 from the raw files and fails if anything in `data/` changes. If your change to the pipeline is meant to change the numbers, commit the regenerated files with it.

Please don't add files the pipeline doesn't produce under `data/`, and don't commit `.DS_Store` or other editor junk. `check_repo_files.py` will tell you if you did.

## Pull requests

- Say what changed and why, in a sentence or two. Link the issue if there is one.
- Say how you tested it.
- Review your own diff once before asking anyone else to. You'll catch things.
- A change to a formula in `metrics.py` needs a test and a note on how the numbers moved.

I merge pull requests myself, usually with a squash so each change is one commit on `main`.

## Questions

Open an [issue](https://github.com/smonroe6/WNBA-Player-Rating/issues/new?title=Question%3A) and start the title with "Question:". There is no chat room or mailing list.
