# iziker-restobar

restobar.iziker.com: bar and restaurant ordering app

**Live:** https://restobar.iziker.com (Cloudflare Worker iziker-restobar)

## Structure
- `site/`: everything that gets published (open `site/index.html` in a browser to preview)
- `mobile/`: the iPhone and Android staff app, linked to the same database ([how to run it](mobile/README.md))
- `.github/`: CI/CD workflows, Dependabot and the pull request template
- `CONTRIBUTING.md`: branch workflow and rollback

## Branches
`main` is production, `develop` is integration, and every change starts on its own `feature/…` or `fix/…` branch.
See [CONTRIBUTING.md](CONTRIBUTING.md).
