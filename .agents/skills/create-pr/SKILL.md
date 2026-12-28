---
name: create-pr
description: Commit the current change and open a draft GitHub pull request for it, with the commit message and PR description in this repository's format. Use whenever committing, pushing a branch or creating a pull request in this repository.
---

# Create a pull request

A pull request starts as one commit; follow-up commits during review are fine.

This is a public repository: follow the Confidentiality section of `AGENTS.md` in the subject, body and PR description. No internal URLs; use P2 and Slack shortlinks and bare Linear keys (`LIN-123`). Don't mention people's names.

## 1. Write the subject

`<Area>: <Summary>`, e.g. `Sites: Show the PHP version for Simple sites`.

- **Area** is the product area or section the change touches, as a user or developer would name it.
  - In the Dashboard (`client/dashboard`), name the narrowest folder in [its directory structure](../../../client/dashboard/docs/directory-structure.md) that covers the whole change, in words. A screen under `app-dotcom/routes/` counts as the area or feature its URL is about. Many past commits use `Dashboard` for everything: don't copy them.
    - One feature: the feature, e.g. `PHP version` for `sites/php-version/`, `DNS` for `domains/dns/`.
    - Several features in one area: the area, e.g. `Sites`, `Domains`, `Billing`.
    - Several areas, the shell, or code shared across areas: `Dashboard`, or `A4A` for the A4A app.
  - Elsewhere, look for precedent in `git log` before naming a new area.
- **Summary** starts with a verb in the imperative.

## 2. Write the commit body

- Plain paragraphs, with no labels, lists or headings, about this commit alone.
- All but the last say why it was needed, in the past tense: first what was wrong, then, for a bug, what caused it.
- The last says how this commit solves it, in the present tense.
- Keep it complete but short enough to read in `git log`. This repository squash-merges PRs with their commits' messages, so these are what `trunk`'s history keeps, and the merged subject links to the PR, whose description gives the full context.
- A follow-up commit during review describes only itself.

Example:

```
Sites: Show the PHP version for Simple sites

The Sites list and site overview showed `-` for the PHP version of Simple sites, even though they run PHP. The version was only fetched for sites with the PHP hosting feature, which Simple sites don't have.

Simple sites now read their PHP version from Core's `core/get-environment-info` ability, for users who can manage the site's options. Other sites still use the hosting PHP endpoint.
```

## 3. Write the PR description

The PR title is the first commit's subject.

**Write it from the whole change**, not by copying a commit body: a PR may have several commits, or commits someone else wrote, and none of them may explain all of it.

- Before writing, read the branch's commits (`git log trunk..HEAD`), its full diff (`git diff trunk...HEAD`), the linked issue and any earlier PRs in the same effort.
- When a commit body already covers the whole change, start from it and expand it.
- When a later push changes what the PR does, rewrite What and Why to match.

**Start from a copy of the template.** It says what each section holds, in its HTML comments:

1. Copy it to a file outside the repository, e.g. `cp .github/PULL_REQUEST_TEMPLATE.md "$BODY"` with `BODY` in your scratchpad directory or from `mktemp`.
2. Fill in each section by following its comment and the examples below, then delete the comments. No `<!--` may be left.
3. Open the PR with `--body-file "$BODY"`, and pass it to `gh pr edit` the same way when you update the description.

On top of the template:

- **Screenshots:** take and upload them as in [verify/screenshots.md](../verify/screenshots.md).
- **How to Test:** start a step with `🤖☑️` only when you ran it on the commit you're pushing and saw its expected result; reading the code or a passing test doesn't count. Leave a step you couldn't run unmarked. A step that fails is a bug: fix it or ask the user, and don't reword the step to match.
- **`## Agent Report`**, after How to Test, instead of the template's line saying where you ran the steps:
  - "🤖☑️ Tested by the agent on <where> at commit <hash>." Leave it out when you ran no step.
  - If any step is unmarked: "⚠️ The agent didn't run testing <steps>: <why>.", with <steps> such as `step 3` or `steps 2 and 3`. <why> must be one of these, with its details:
    - No dev server serves this checkout, as `browse.cjs` reported, and the Calypso Live preview isn't built yet.
    - `browse.cjs` couldn't log in, and none of the other ways in [Logging in](../verify/browser.md#logging-in) worked. With no internet, a WordPress.com Dashboard step must be run [offline](../verify/browser.md#offline) instead.
    - It needs a state that no test account is in and no [stub](../verify/browser.md#stubbing-responses) can show.
    - It would make a change, and the user didn't offer an account to make it on.

    Any other reason, such as "it needs a signed-in browser", isn't one: run the step.
- **Self-improvement report**, after the Agent Report: a collapsed `<details>` block whose `<summary>` is `<strong>Self-improvement report</strong>`, formatted like the one under Details, with a `#### 🤯 Inconsistent patterns` heading.
  - Under it, list places where the code you touched showed more than one way to do the same thing, used a deprecated pattern, or disagreed with the docs: at most the two that cost you the most time or would most likely mislead the next change.
  - Name the files, and say which way you followed and why.
  - When you found none, write "No inconsistent patterns found." instead of the list.
  - Leave out the block only when you wrote no code that could follow a pattern, such as a dependency bump, a docs-only change, a config value or feature flag toggle, a revert, or regenerated files.

A finished description:

```
Part of DOTMSD-1611

## What

Show the PHP version of Simple sites in the Sites list and site overview, where it showed `-`.

- Simple sites show it to users who can manage the site's options.
- Other sites are unchanged.

| | Before | After |
|---|---|---|
| Sites list | (screenshot) | (screenshot) |
| Site overview | (screenshot) | (screenshot) |

## Why

Before this change, the Sites list and site overview showed `-` for the PHP version of every Simple site, even though they run PHP.

This was because the version was only fetched for sites with the PHP hosting feature, and Simple sites don't have it.

## Details

<details>
<summary>Details</summary>

- `canViewPHPVersion` in `client/dashboard/sites/php-version/utils.ts` allows sites with the PHP hosting feature, and Simple sites whose user has `manage_options`. The Sites list field and the site overview both use it.
- `fetchSiteEnvironmentInfo` in `@automattic/api-core` runs Core's `core/get-environment-info` ability, and `siteEnvironmentPHPVersionQuery` in `@automattic/api-queries` trims its version to major.minor, e.g. `8.3`.
- This is an alternative to #116059, which needed a backend change.

</details>

## How to Test

1. 🤖☑️ As an admin of a Simple site, open `/sites`, enable the PHP column in **View options**. Verify that the site shows its PHP version.
2. 🤖☑️ Open the site's overview. Verify that it shows the PHP version too.
3. 🤖☑️ Verify that an Atomic site is unchanged.
4. On an Atomic site, change the PHP version in **Server settings**, then open `/sites`. Verify that the site shows the new version.

## Agent Report

🤖☑️ Tested by the agent on a local dev server at commit 4c0c0bb.

⚠️ The agent didn't run testing step 4: it would make a change, and the user didn't offer an account to make it on.

<details>
<summary><strong>Self-improvement report</strong></summary>

#### 🤯 Inconsistent patterns

- Some Sites list fields check access through helpers such as `canViewPHPVersion` in `client/dashboard/sites/php-version/utils.ts`, while others check it inline in their field definitions. Followed the helper, which the site overview also uses.

</details>
```

What and Why for a change of approach:

```
## What

On checkout's main renewal URL, `/checkout/renew/:subscriptionId`, take the header's brand from the cart instead of the URL.

| Case | Before | After |
|---|---|---|
| Akismet renewal | WordPress.com logo and close button | Akismet header |
| Site plan renewal | WordPress.com logo and close button | Unchanged |
| While the cart loads | Brand chosen from the URL | No logo or close button |

## Why

Before this change, checkout needed a separate renewal URL per service, such as `/checkout/akismet/renew/:subscriptionId`, to brand its header, although the server already knows what is being renewed. So on the main URL, `/checkout/renew/:subscriptionId`, an Akismet renewal showed the WordPress.com logo. Users rarely saw this bug, since Akismet links use the Akismet URL.

This was because the header chose its brand from the URL alone. The cart knows the renewal's type, but the header renders before the cart loads, so it couldn't use it.
```

## 4. Open the PR

1. Unless told specifically otherwise, branch off the latest `trunk`, named `<prefix>/<short-kebab-description>` with a single slash, because multiple slashes break Calypso Live testing. The prefix is `add/` (new feature), `update/` (iterating on an existing one), `fix/` (fixing something broken) or `try/` (experiment). If the change touches `desktop/`, use `desktop/` instead (e.g. `desktop/fix-window-open`), because `.buildkite/pipeline.yml` builds the desktop app for `desktop/*` branches but not for the other prefixes above. Get it right before the first push: renaming a branch closes its PR. Don't use Linear's autogenerated branch name (e.g. `dotcom-17900-…`), which has no prefix.
2. Run the `verify` skill ([verify/SKILL.md](../verify/SKILL.md)). Skip this for docs-only changes.
   - Run at least the CI type-check for the code you touched.
   - Run the browser check whenever `verify` calls for one: for a change users can see (UI, or new or changed translatable strings), and for a refactor of code that renders screens. In it, run each How to Test step and mark it as in [How to Test](#3-write-the-pr-description).
   - First run `browse.cjs` on one affected path. Only if it reports that no dev server serves this checkout can the browser check wait for the draft's Calypso Live preview (see [Choosing where to test](../verify/browser.md#choosing-where-to-test)). Being asked to open a draft doesn't defer a check you can run now. If it can't log in, follow [Logging in](../verify/browser.md#logging-in): the preview uses the same login.
3. For a change users can see, handle screenshots:
   - Ask the user whether they want before/after screenshots, or take them without asking if no one is there.
   - Preview them with `node .agents/skills/verify/scripts/preview.cjs "$OUT"` and `open` the page it writes. If the user is there, ask whether they want to adjust anything, and wait for both answers before committing.
   - If the browser check waits for the Calypso Live preview, do this after it instead.
4. Commit, push, and open the PR as a draft, with `--body-file "$BODY"`. If the browser check waited for the preview, run it once the preview is built, then add the screenshots, mark the steps you ran and fill in the Agent Report before marking the PR ready.

Omit tool attribution such as a "Generated with Claude Code" footer or a `Co-Authored-By` trailer.
