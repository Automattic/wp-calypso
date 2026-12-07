<!--
Link the related GitHub or Linear issue: "Fixes #123" or "Fixes LIN-123" when merging resolves it, "Part of LIN-123" when it doesn't, e.g. it still needs a separate deploy. Remove the line when there is no issue.
-->

Fixes #

## What

<!--
One sentence in the imperative saying what changes for users or developers, e.g. "Show the PHP version of Simple sites in the Sites list and site overview." When behaviour differs by case, add a short bulleted list or a small before/after table. Code changes go under Details, except in a refactor, where what moves where is the change.
For a change users can see (UI, or new or changed translatable strings), add "Before / After" screenshots after this text: reviewers check the expected state against them, and the a8ci18n bot asks for a screenshot of new strings for translators.
-->

## Why

<!--
Why this change was needed: at most two short paragraphs, in the past tense. The first, one to three sentences without identifiers from the code (function, file or endpoint names), says what was wrong or the goal the change serves, and who was affected and how often. The second says how the code worked before and what caused the problem, or for a change of approach what the old approach cost. Stop there: the fix belongs in What, and measurements, examples, scope decisions and limitations in Details. Don't leave the reason behind a link: it may be private or stop working. It's easy to see what a PR does but much harder to find out why it was made, particularly when researching old changes in history.
-->

## Details

<!--
What What and Why leave out: which components, hooks, selectors, endpoints or feature flags change and how, trade-offs, rejected alternatives, scope decisions, measurements, case-by-case walkthroughs, and work left for a follow-up. Remove this section when What already names everything the diff does.
State the rollout order when changes must ship in a particular sequence.
-->

<details>
<summary>Details</summary>

-

</details>

## How to Test

<!--
Steps a reviewer can follow on Calypso Live or a local dev server: where to go, what to do, and what to expect. Keep each step to one action and its result, starting with any setup it needs (site, account, flag); for a fix, also say what happens without it. If the change runs in more than one app (for example Dashboard and A4A, or Calypso and Jetpack Cloud), include steps for each.
List any companion patches above step 1 and say which steps or environments need each patch. Link public PRs, and reference private PRs by the private links, such as 12345-ghe-Automattic/wpcom.
Run every step before asking for review, then add one short line naming the commit and where you ran them. Skip a step only when you can't run it (for example, it needs access you don't have, or changes something you can't undo): keep it in the list and say after the steps why you skipped it.
-->

1.
