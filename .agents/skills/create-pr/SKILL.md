---
name: create-pr
description: Commit the current change and open a draft GitHub pull request for it, with the commit message and PR description in this repository's format. Use whenever committing, pushing a branch or creating a pull request in this repository.
---

# Create a pull request

A pull request starts as one commit; follow-up commits during review are fine.

This is a public repository: follow the Confidentiality section of `AGENTS.md` in the subject, body and PR description. No internal URLs; use P2 and Slack shortlinks and bare Linear keys (`LIN-123`). Don't mention people's names.

## 1. Write the subject

`<Area>: <Summary>`, e.g. `Sites: Show the PHP version for Simple sites`.

- **Area** is the product area or section the change touches, as a user or developer would name it. Look for precedent before naming a new one.
- **Summary** starts with a verb in the imperative.

## 2. Write the commit body

Plain paragraphs, with no labels, lists or headings, about this commit alone. All but the last state why it was needed, in the past tense: first what was wrong, then, for a bug, what caused it. The last paragraph states the fix: how this commit solves it, in the present tense. Keep it complete but short enough to read in `git log`. This repository squash-merges PRs with their commits' messages, so these are what trunk's history keeps, and the merged subject links to the PR, whose description gives the full context. A follow-up commit during review describes only itself.

Example:

```
Sites: Show the PHP version for Simple sites

The Sites list and site overview showed `-` for the PHP version of Simple sites, even though they run PHP. The version was only fetched for sites with the PHP hosting feature, which Simple sites don't have.

Simple sites now read their PHP version from Core's `core/get-environment-info` ability, for users who can manage the site's options. Other sites still use the hosting PHP endpoint.
```

## 3. Write the PR description

The PR title is the first commit's subject. The description follows `.github/PULL_REQUEST_TEMPLATE.md`, without its HTML comments.

Write it from the whole change, not by copying a commit body: a PR may have several commits, or commits someone else wrote, and none of them may explain all of it. Before writing, read the branch's commits (`git log trunk..HEAD`), its full diff (`git diff trunk...HEAD`), the linked issue and any earlier PRs in the same effort. When a commit body already covers the whole change, start from it and expand it. When a later push changes what the PR does, rewrite What and Why to match.

Start with a line linking the related GitHub or Linear issue: `Fixes #123` or `Fixes LIN-123` when merging resolves it, `Part of LIN-123` when it doesn't, e.g. it still needs a separate deploy. Leave the line out when there is no issue.

If the change adds new translatable strings, add this warning next, so a human remembers the label (see the String Freeze section of [docs/i18n.md](../../../docs/i18n.md#string-freeze)):

```
> [!IMPORTANT]
> This PR introduces new translatable strings. To ship them translated, add the `[Status] String Freeze` label as soon as they are final.
```

Readers scan What and Why, often without knowing the code. Put the summary first and the context after it, and move what only a careful reviewer needs to Details. Context that doesn't fit What and Why goes to Details; don't drop it.

Next, add a `## What` heading: one sentence in the imperative saying what changes for users or developers, not which function changes. When behaviour differs by case, add a short bulleted list (about five items at most) or a small before/after table. Code changes go under Details. For a refactor, what changes for developers is the code's structure: say what moves where, in a short list if it has several parts.

For a change users can see (UI, or new or changed translatable strings), add before/after screenshots under `## What`, after its text. Take and upload them as in [verify/screenshots.md](../verify/screenshots.md).

Then add a `## Why` heading: at most two short paragraphs, in the past tense. The first, one to three sentences without identifiers from the code (function, file or endpoint names), says what was wrong or the goal the change serves, and who was affected and how often (say so if it was rare). The second says how the code worked before and what caused the problem, or for a change of approach what the old approach cost, only as much as a reader needs to follow it. Stop there: the fix belongs in What, and measurements, examples, scope decisions and limitations belong in Details. Connect the sentences (because, so, but, however). Restate the motivation of the linked issue and earlier PRs in your own words: Why must make sense without opening a link, which may be private or stop working.

Then add a `## Details` heading listing what What and Why leave out: which components, hooks, selectors, endpoints or feature flags change and how, trade-offs, rejected alternatives, scope decisions, measurements, case-by-case walkthroughs, and work left for a follow-up. Put the list in a collapsed `<details>` block whose `<summary>` is `Details`, with a blank line after `<summary>` and before `</details>` so that GitHub renders the Markdown inside. When changes must ship in a particular sequence, state the rollout order under Details, before the `<details>` block. Leave out Details only when What already names everything the diff does.

Next, add a `## How to Test` heading with numbered steps a reviewer can follow on Calypso Live or a local dev server: the URL path to open, what to do, and what to expect. Keep each step to one action and its result, starting with any setup it needs (site, account, flag); for a fix, also say what happens without it. If the change runs in more than one app (for example Dashboard and A4A, or Calypso and Jetpack Cloud), include steps for each. Don't list tests or CI runs; the checks already show them.

List any companion patches above step 1 and say which steps or environments need each patch. Link public PRs, and reference private PRs by the private links, such as 12345-ghe-Automattic/wpcom.

Start a step with `🤖☑️` only when you ran it on the commit you're pushing and saw its expected result; reading the code or a passing test doesn't count. Leave a step you couldn't run unmarked. A step that fails is a bug: fix it or ask the user, and don't reword the step to match.

After How to Test, add a `## Agent Report` heading with "🤖☑️ Tested by the agent on <where> at commit <hash>." and, if any step is unmarked, "⚠️ The agent didn't run testing <steps>: <why>.", with <steps> such as `step 3` or `steps 2 and 3`. Leave out the first line when you ran no step.

Then add a collapsed `<details>` block whose `<summary>` is `<strong>Self-improvement report</strong>`, formatted like the one under Details. In it, under a `#### 🤯 Inconsistent patterns` heading, list places where the code you touched showed more than one way to do the same thing, used a deprecated pattern, or disagreed with the docs: at most the two that cost you the most time or would most likely mislead the next change. Name the files, and say which way you followed and why. When you found none, write "No inconsistent patterns found." instead of the list. Leave out the block only when you wrote no code that could follow a pattern, such as a dependency bump, a docs-only change, a config value or feature flag toggle, a revert, or regenerated files.

Example:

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
3. Verify that an Atomic site is unchanged.

## Agent Report

🤖☑️ Tested by the agent on a local dev server at commit 4c0c0bb.

⚠️ The agent didn't run testing step 3: it needs an Atomic site, and none was available.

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

1. Unless told specifically otherwise, branch off the latest `trunk`, named `<prefix>/<short-kebab-description>` with a single slash, because multiple slashes break Calypso Live testing. The prefix is `add/` (new feature), `update/` (iterating on an existing one), `fix/` (fixing something broken) or `try/` (experiment). Don't use Linear's autogenerated branch name (e.g. `dotcom-17900-…`), which has no prefix.
2. Run the `verify` skill ([verify/SKILL.md](../verify/SKILL.md)), at least the CI type-check for the code you touched, plus the browser check for a change users can see (UI, or new or changed translatable strings). In the browser check, run each How to Test step and mark it as in [How to Test](#3-write-the-pr-description). The browser check can wait for the draft's Calypso Live preview (see [Choosing where to test](../verify/browser.md#choosing-where-to-test)). Skip this for docs-only changes.
3. For a change users can see, ask the user whether they want before/after screenshots, or take them without asking if no one is there. Preview them with `node .agents/skills/verify/scripts/preview.cjs "$OUT"` and `open` the page it writes; if the user is there, ask whether they want to adjust anything, and wait for both answers before committing. If the browser check waits for the Calypso Live preview, do this after it instead.
4. Commit, push, and open the PR as a draft. If the browser check waited for the preview, run it once the preview is built, then add the screenshots, mark the steps you ran and fill in the Agent Report before marking the PR ready.

End each commit message with a `Co-Authored-By` trailer for the model that wrote it, such as `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; the squash merge keeps it in trunk's history. Leave tool attribution such as a "Generated with Claude Code" footer out of the PR description.
