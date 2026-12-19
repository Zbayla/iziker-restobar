# Workflow

| Branch | Purpose |
|---|---|
| `main` | Production. Protected: changes arrive only by pull request with CI passing. Every merge deploys. |
| `develop` | Integration. Collect finished features here when you want to test several together. |
| `feature/<name>`, `fix/<name>` | One branch per feature or fix. |

1. `git switch main && git pull`
2. `git switch -c feature/<short-name>`
3. Edit files in `site/`, commit, then `git push -u origin feature/<short-name>`
4. Open a pull request into `main` (or `develop`). CI checks the HTML and scans for secrets.
5. **Squash and merge**: one clean commit per feature on `main`. The branch is deleted automatically.
6. The **Deploy** workflow checks again and publishes `site/`.

## Rollback
Revert the merge commit on a new branch and open a PR, or re-run the last good Deploy run from the Actions tab.
