# Community standards files

> For agentic workers: use superpowers:executing-plans. Tick boxes only after the check has run.

**Goal:** Fill the gaps on the repo's GitHub "Community Standards" page: a code of conduct, a contributing guide, a security policy and issue templates. License, README and the PR template are already there.

**Branch:** `feature/community-standards`

## Where things stand

GitHub's community profile for this repo lists a license, a README and a pull request template. It has no code of conduct, no contributing file, no issue template, and no security policy.

Things the new files need to agree with:

- Tests are `python -m pytest` (Python) and `npm test` (the site's JavaScript).
- `python check_repo_files.py` has to pass, or CI fails.
- Work goes on a `feature/` or `fix/` branch and reaches `main` through a pull request. Nobody commits to `main`.
- The PR template already has a checklist. The contributing guide should point to it, not repeat it.
- Existing labels: `bug`, `design`, `process`, `site`, `documentation`, `enhancement`, `question`, `good first issue`, `help wanted`.
- The repo is public and has no server or logins. A "security" problem here is mostly a leaked key, a bad dependency, or the update workflow doing something it shouldn't. The policy should say that in plain words and not pretend this is a bank.

## Decisions (all settled)

- **D1 Contact address.** Settled: security uses the GitHub report button; conduct reports go through the owner's GitHub profile (no email in the repo). The code of conduct and security policy both need a way to reach you privately. Options: your GitHub profile, a new throwaway email, or GitHub's "Report a vulnerability" button only. I recommend the button for security (no email in a public file) and GitHub's private contact for conduct reports. Tell me if you would rather list an email.
- **D2 Code of conduct text.** Option A: the Contributor Covenant 2.1, word for word. It is the standard, GitHub recognizes it, and people know what it means. Option B: a short version I write in plain language (about 15 lines). I recommend A with your contact filled in. It is long, but it is the one file nobody wants to be creative with.
- **D3 Issue forms or templates.** GitHub supports markdown templates and fill-in forms (YAML). Forms are tidier and harder to skip. I recommend forms.
- **D4 Blank issues.** Allow them, or force people through a template. I recommend allowing them, since this is a small project.

## Requirements

- **R1** `CODE_OF_CONDUCT.md` exists at the repo root and GitHub's community page recognizes it.
- **R2** The code of conduct names a private way to report a problem (per D1) and says who reads reports.
- **R3** `CONTRIBUTING.md` exists, is recognized by GitHub, and says in order: how to set up and run the tests, how to name a branch, how to open a PR, and what checks run.
- **R4** `CONTRIBUTING.md` says what kinds of help are wanted (data bugs, site fixes, docs) and how to ask before starting something big.
- **R5** `CONTRIBUTING.md` links the PR template and the code of conduct instead of copying them, and never tells anyone to commit to `main`.
- **R6** Every command in `CONTRIBUTING.md` was run and works as written.
- **R7** `SECURITY.md` exists, is recognized by GitHub, and says what counts as a security problem here, how to report it privately, and roughly how fast to expect a reply.
- **R8** Private vulnerability reporting is turned on in the repo settings, if D1 picks the button. This setting is yours to approve.
- **R9** `.github/ISSUE_TEMPLATE/` has a bug report template and a feature or idea template. A third one for wrong or missing player data is worth it, since that is the most likely report. GitHub recognizes them as issue templates.
- **R10** Each template asks only what helps: what happened, what you expected, which page or season, a link or screenshot. No more than six fields.
- **R11** Templates apply existing labels automatically (`bug`, `enhancement`, and `documentation` or a data label). If a label is missing, add it before the PR.
- **R12** `.github/ISSUE_TEMPLATE/config.yml` points questions to the right place and states the blank-issue choice from D4.
- **R13** All prose is plain, short and sounds like a person wrote it. No em dashes, no emojis in headings, no "we're thrilled", no lists of three for show. Each file gets a pass against poteto's unslop checklist.
- **R14** No file claims something that is not true (no response-time promise you cannot keep, no checks CI does not run).
- **R15** After merge, GitHub's community profile shows all items complete. Check with `gh api repos/smonroe6/WNBA-Player-Rating/community/profile`.
- **R16** `python check_repo_files.py` and the existing tests still pass. The new files are docs only and touch no pipeline code.

## Phases

### Phase 1: Contributing guide (R3, R4, R5, R6, R13, R14)

The biggest file, and the other files link to it.

- [x] Draft `CONTRIBUTING.md`: ways to help, set up and run tests, branch and PR steps, what CI checks, where to ask questions.
- [ ] Run every command in it from a clean clone in a temp folder. (Done in a fresh clone of the branch: `check_repo_files.py`, pytest and the JS tests pass. `pip install` and the browser check were not re-run there; CI runs both.)
- [x] Unslop pass.

**Done when:** a fresh clone follows the file top to bottom and the tests pass, and `grep -c '—' CONTRIBUTING.md` prints 0.

### Phase 2: Code of conduct (R1, R2, R13)

- [x] Add `CODE_OF_CONDUCT.md` per D2, with the contact from D1.
- [x] Link it from `CONTRIBUTING.md` and the README.

**Done when:** the file is at the root and the contact line is filled in (no placeholder text left; `grep -n 'INSERT' CODE_OF_CONDUCT.md` prints nothing).

### Phase 3: Security policy (R7, R8, R13, R14)

- [x] Add `SECURITY.md`: what to report (leaked keys, workflow or dependency problems), what is not a security issue (wrong stats go to a normal issue), how to report, what to expect.
- [x] With your yes, turn on private vulnerability reporting (done 2026-12-20; the API now returns `enabled: true`): `gh api -X PUT repos/smonroe6/WNBA-Player-Rating/private-vulnerability-reporting`.

**Done when:** `gh api repos/smonroe6/WNBA-Player-Rating/private-vulnerability-reporting` says `enabled: true`.

### Phase 4: Issue templates (R9, R10, R11, R12, R13)

- [x] Add `bug_report.yml`, `feature_request.yml`, `data_problem.yml` and `config.yml` under `.github/ISSUE_TEMPLATE/`.
- [x] Confirm the labels they use exist; create any that are missing. (`bug` and `enhancement` exist; none needed.)
- [x] Validate the YAML parses (`python -c "import yaml,glob; [yaml.safe_load(open(f)) for f in glob.glob('.github/ISSUE_TEMPLATE/*.yml')]"`).

**Done when:** the YAML parses and each label named in a template shows in `gh label list`. The forms rendering on GitHub can only be seen after the push, so that part is checked in Phase 5.

### Phase 5: Review and ship (R15, R16)

- [ ] Run `python -m pytest`, `npm test`, `python check_repo_files.py`.
- [ ] Self-review `git diff main...HEAD`.
- [ ] Independent review by a fresh subagent against R1 to R16.
- [ ] Push, open the PR from the PR template, link this plan.
- [ ] After you merge: open the issue chooser (`/issues/new/choose`) to confirm the forms render, and re-run the community profile check.

**Done when:** the community profile lists code of conduct, contributing, security policy and issue templates, and the new issue page shows the three forms.

## Requirement coverage

R1 P2 · R2 P2 · R3 P1 · R4 P1 · R5 P1 · R6 P1 · R7 P3 · R8 P3 · R9 P4 · R10 P4 · R11 P4 · R12 P4 · R13 P1 to P4 · R14 P1, P3 · R15 P5 · R16 P5

## Out of scope

A support file, funding file, CODEOWNERS, discussions, and a changelog. None of them are on the community checklist.

## Independent review (2026-12-20)

A fresh agent reviewed the branch against R1 to R16. Met: R1 to R5, R9 to R11, R16. Findings and what I did:

- **High: the security link depends on private reporting, which is off.** `SECURITY.md` and `config.yml` send people to "Report a vulnerability". (Later, once the setting was on, GitHub showed its own "Report a security vulnerability" entry in the issue chooser, so the `config.yml` link was removed as a duplicate in `fix/remove-duplicate-security-link`. `SECURITY.md` still points to the Security tab.) Added a fallback to `SECURITY.md` (open an issue asking for a private route). Turning the setting on is still the owner's call and must happen before merge (R8 is now done: the owner said yes and the setting is on).
- **Medium: no contact link for questions (R12).** Added a "Question" link to `config.yml`.
- **Medium: conduct reports start with a public issue.** Kept, per D1, but it is a real weakness: the reporter has no private channel until the owner replies somewhere else. Listed as a known gap in the PR. An email address would fix it.
- **Low:** `SECURITY.md` says "I'll try to reply within a week"; the owner should confirm that is realistic. Added the `--chrome` note for non-macOS users and a link to the PR template in `CONTRIBUTING.md`. The README heading keeps the README's own emoji style.

## Update (2026-12-20): email route added

After the review above, the owner agreed to an email route and a two-week reply time. This replaces D1's "no email in the repo" and the public-issue fallback in `CODE_OF_CONDUCT.md` and `SECURITY.md`, and closes the two open items in the review (the conduct-report weakness and the reply time). The address used is the one already public in the README's Connect section. Private vulnerability reporting stays the first route for security reports; the email is the fallback.

