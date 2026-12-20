# Security policy

This project has no accounts, no database and no server. The site is static files in your browser, and the data comes from a public stats page. So the realistic security problems are small:

- a secret or token that got committed
- a dependency with a known vulnerability
- the GitHub workflows doing something they shouldn't, like running untrusted code or writing where they shouldn't
- a page that can be made to run someone else's script

Wrong ratings, a player on the wrong team or a broken page are not security problems. Please open a normal issue for those.

## Reporting a problem

Use GitHub's private reporting: go to the [Security tab](https://github.com/smonroe6/WNBA-Player-Rating/security) and choose "Report a vulnerability". That sends it to the owner only. If you don't see that option, open an issue that says only that you have a security report and would like a private way to send it, and leave the details out. Please don't post the details in a public issue.

Say what you found, where it is, and how to reproduce it. A rough note is fine.

## What to expect

This is a side project run by one person, so I can't promise a fast turnaround. I'll try to reply within a week, and I'll tell you if I can't fix something soon. Once it's fixed I'm happy to credit you if you'd like.

## Supported versions

Only the latest version on `main` and the live site. There are no older releases.
