CI config runs with repository secrets and write tokens, so a mistake here can leak secrets or let a PR
author run code with them.

- `pull_request_target`, `workflow_run` and `issue_comment` jobs run from the default branch with secrets.
  They must not check out or execute PR code, and must reject fork PRs and authors without write access.
- `${{ github.event.* }}` values that a PR author or commenter controls (title, body, branch name, comment
  text, labels) must not be interpolated into `run:`. Pass them through `env:` and quote them.
- Third-party actions are pinned to a full commit SHA. Automattic-owned actions may use a branch or tag.
- `permissions` is set per job and no wider than the job needs. `id-token: write` only where OIDC is used.
- Secrets are never echoed, written to artifacts or passed to steps that don't need them.
- New `package.json` `postinstall` or `prepare` scripts, and dependencies from a URL or git ref, run on
  every install: say what they run.
- A change to a required check's name or trigger can block every PR; say which checks it affects.
