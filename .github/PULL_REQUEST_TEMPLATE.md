<!--
Link the related GitHub or Linear issue:
- "Fixes #123" or "Fixes LIN-123" when merging resolves it.
- "Part of LIN-123" when it doesn't, e.g. it still needs a separate deploy.
- Remove the line when there is no issue.
-->

Fixes #

<!--
If the change adds new translatable strings, add this warning here, so someone remembers the label (see the String Freeze section of docs/i18n.md):

> [!IMPORTANT]
> This PR introduces new translatable strings. To ship them translated, add the `[Status] String Freeze` label as soon as they are final.
-->

## What

<!--
- One sentence in the imperative saying what changes for users or developers, e.g. "Show the PHP version of Simple sites in the Sites list and site overview."
- When behaviour differs by case, add a short bulleted list (about five items at most) or a small before/after table.
- Code changes go under Details, except in a refactor, where what moves where is the change.
- For a change users can see (UI, or new or changed translatable strings), add "Before / After" screenshots after the text: reviewers check the expected state against them, and the a8ci18n bot asks for a screenshot of new strings for translators.
-->

## Why

<!--
Why this change was needed: at most two short paragraphs, in the past tense. It's easy to see what a PR does but much harder to find out why it was made, particularly when researching old changes in history.
- The first, one to three sentences without identifiers from the code (function, file or endpoint names), says what was wrong or the goal the change serves, and who was affected and how often (say so if it was rare).
- The second says how the code worked before and what caused the problem, or for a change of approach what the old approach cost, only as much as a reader needs to follow it.
- Stop there: the fix belongs in What, and measurements, examples, scope decisions and limitations in Details.
- Connect the sentences (because, so, but, however).
- Restate the motivation of the linked issue and earlier PRs in your own words: don't leave the reason behind a link, which may be private or stop working.
-->

## Details

<!--
Everything What and Why leave out, so nothing is dropped:
- Which components, hooks, selectors, endpoints or feature flags change and how.
- Trade-offs, rejected alternatives and scope decisions.
- Measurements and case-by-case walkthroughs.
- Work left for a follow-up.
State the rollout order here when changes must ship in a particular sequence. Remove this section when What already names everything the diff does.
-->

<details>
<summary>Details</summary>

-

</details>

## How to Test

<!--
Steps a reviewer can follow on Calypso Live or a local dev server:
- Keep each step to one action and its result: where to go, what to do, and what to expect. Start with any setup it needs (site, account, flag).
- For a fix, also say what happens without it.
- If the change runs in more than one app (for example Dashboard and A4A, or Calypso and Jetpack Cloud), include steps for each.
- List any companion patches above step 1 and say which steps or environments need each patch. Link public PRs, and reference private PRs by the private links, such as 12345-ghe-Automattic/wpcom.
- Don't list tests or CI runs; the checks already show them.
- Run every step before asking for review, then add one short line naming the commit and where you ran them.
- Skip a step only when you can't run it (for example, it needs access you don't have, or changes something you can't undo): keep it in the list and say after the steps why you skipped it.
-->

1.
