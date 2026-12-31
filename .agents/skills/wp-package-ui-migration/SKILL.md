---
name: wp-package-ui-migration
description: 'Use when replacing `@wordpress/components` components with `@wordpress/ui` ones, or deciding whether to.'
---

# Migrate from `@wordpress/components` to `@wordpress/ui`

`@wordpress/components` remains supported, and the move to `@wordpress/ui` happens one component at a time. A component with a similar name is not necessarily a replacement.

For choosing, composing and styling `@wordpress/ui` components, use the `wp-package-ui` skill.

## 1. Decide whether to migrate

- Check that the component is recommended in `@wordpress/ui`, with the first of these that the project has:
  1. The project's ESLint, if it enables the `@wordpress/use-recommended-components` rule. Lint a one-line probe such as `printf "import { Button } from '@wordpress/ui';" | npm exec --no -- eslint --stdin --stdin-filename probe.js`. With pnpm, use `pnpm exec eslint`, and with Yarn, use `yarn eslint`. Look only for a message with the rule name `@wordpress/use-recommended-components`, and ignore reports from other rules, such as unused variables or formatting. A message from that rule that says the component is not yet recommended means it is not ready to adopt, and no message from that rule means it is recommended. If the project sets `allowUseWithCaution: true`, a "Use with caution" component also passes the probe, so the probe cannot tell it from a recommended one. Then follow the caution guidance below. The rule's [documentation](https://github.com/WordPress/gutenberg/blob/trunk/packages/eslint-plugin/docs/rules/use-recommended-components.md) explains the options. The list of recommended components lives in `@wordpress/eslint-plugin`, so the answer reflects the installed version of that plugin, not of `@wordpress/ui`; recommend that the project update `@wordpress/eslint-plugin` together with `@wordpress/ui`.
  2. The Design System MCP server, if it is available and the project does not enable the rule. Use `get_components`, then `get_component_details`. The server can describe the latest version of the components, while the version installed in the project can differ, so check that the installed `@wordpress/ui` has the component and the props you need.
- Do not migrate mechanically, and do not migrate a component only because a replacement exists. Migrate when you are already changing that code, when the new component brings a tangible benefit, or when the legacy component is deprecated.
- For a narrow text or prop change, keep the component that is already there.
- Check whether the project configures `@wordpress/use-recommended-components` with `allowUseWithCaution: true`. If it does, adopting components marked "Use with caution" in the Storybook is fine alongside stable ones. Do this in new UI that uses only `@wordpress/ui` components. Do not do it in a view that mixes `@wordpress/components` and `@wordpress/ui`, because their visual design and behavior can differ. Without that option, treat "Use with caution" components as not ready to adopt.

## 2. Take an inventory with ESLint

Run the project's installed tools, and never a bare `npx`, which downloads a package that is not installed and does not ask first in a non-interactive shell. The commands below use npm. With pnpm, use `pnpm exec eslint`, and with Yarn, use `yarn eslint`.

This applies when the project enables the `@wordpress/use-recommended-components` rule. It is not part of the plugin's `recommended` preset, so turn it on explicitly in the project's ESLint configuration. For the configuration format, read the **Usage** section of the `README.md` in the installed `@wordpress/eslint-plugin` package. Use ESLint's JSON output as the source of the inventory, and do not search the code by hand.

- Run the project's installed ESLint, for example `npm exec --no -- eslint . --format json --output-file eslint-report.json`, limited to the source directories if the project is large. Read the report, and do not commit it.
- Keep only the messages with the `ruleId` `@wordpress/use-recommended-components`. Each has the `filePath`, `line` and `column` of the import, and a `message` that says what to use instead.
- Group the messages by the imported component and count them. Some messages do not name the component, so read the import specifier at the reported line and column. List the most used components first.
- Follow what each message says, because not every report is a candidate for migration. Some messages name a `@wordpress/ui` replacement. Others say to write your own CSS, or that the component is planned for deprecation, and have no `@wordpress/ui` replacement to migrate to. Some depend on the project: the message for `Menu` from `@wordpress/components` says to use `Menu` from `@wordpress/ui` only in the Gutenberg repository, and to continue using `DropdownMenu` elsewhere. A flagged `@wordpress/ui` component is not recommended yet, or is marked "Use with caution".
- If the project uses ESLint's suppressions baseline, the suppressed reports are in `suppressedMessages` on each file's result, not in `messages`. They have the same fields, so filter them by the same `ruleId` and include them in the inventory. Reports silenced by an inline `eslint-disable` comment are there too, with `"kind": "directive"` in their `suppressions`. Those can be intentional exceptions, so list them separately.
- Show the inventory to the user, and migrate one component at a time from it.

## 3. Check the target version

- If the application bundles `@wordpress/ui`, check the installed version for the exports and props you need.
- If WordPress provides `@wordpress/components` at runtime, check the minimum WordPress version you support. `@wordpress/ui` is an npm package and is not provided by WordPress, so it must be bundled.
- Follow the setup in the package README for each document where the component renders, including iframes and popup windows. Test overlays and focus in their real rendering document, especially next to `@wordpress/components` overlays.

## 4. Read the migration guide, then compare contracts

- Look for a migration guide in the installed `@wordpress/components` package, at `src/<component-folder>/stories/migration-guide.mdx`, where the folder is the legacy component's name in kebab-case, such as `src/checkbox-control/stories/migration-guide.mdx`. Some components share a guide: `TextControl` uses the one in `src/input-control`, and `FormToggle` the one in `src/toggle-control`. If the ESLint message links to a migration guide, use the component named in that link. Find the package directory with `node -p "require('path').dirname(require.resolve('@wordpress/components/package.json'))"`. Links to the Storybook, such as those in ESLint messages, are not readable by agents, so read the file instead. Use the guide for renamed props, changed callbacks and removed behavior. If the package is not installed, rely on the guides on GitHub, such as the [`SelectControl` migration guide](https://github.com/WordPress/gutenberg/blob/trunk/packages/components/src/select-control/stories/migration-guide.mdx). Not every component has a guide.
- Without a guide, or to check one, compare the old and new component yourself: accepted values and defaults, controlled and uncontrolled state, callback arguments, rendered semantics, ref targets, styling hooks, keyboard and focus behavior, and submitted form values.
- Do not assume props keep their names. For example, `onChange` can become a differently named callback with a different argument.
- Check extension points your code exposes to others, such as SlotFill children and render callbacks. An adapter that handles your own callers may not handle values that other plugins pass.

## 5. Migrate the styles with the component

- Use the new component's design as it is. Do not override its appearance: no custom colors, borders, radii, typography, shadows or spacing inside the component, and no CSS that only reproduces how the legacy component looked. Remove that CSS during the migration. Use the component's props for variants, tones and sizes.
- The only styles that belong with the component are sizing and layout, such as its width or its position in a layout. The component does not decide those, so the code that uses it does, usually with `Stack` or a layout style on a wrapper.
- Delete selectors that target internal `.components-*` class names. They do not apply to `@wordpress/ui` components and are not stable. A selector can be shared with legacy components that remain in the project, so remove it only after checking that no remaining component uses it.
- Replace legacy Sass color variables and `--wp-admin-*` custom properties in the code you touch with `--wpds-*` tokens chosen by semantic role. For the tokens, use the `wp-package-theme` skill.
- Replace hand-built layout and text around the component with `Stack`, `Text` and `Link` when that matches the existing design.
- Prefer a recommended `@wordpress/ui` or `@wordpress/components` component over one from an application or plugin component library when it covers the same use.
- If a new component seems to misbehave, suspect a CSS reset or specificity conflict in your project before adding a workaround.
- If a feature or design that the legacy component had is missing from the new component, do not override the new component's styles to get it. Follow "When a component lacks something" in the `wp-package-ui` skill. You can also keep the legacy component for that use in the meantime.

## 6. Migrate and verify

- Migrate one component or area at a time, and keep the change focused.
- Use documented props and public exports only. Do not import from package-private paths or copy a component's implementation.
- If the public API cannot meet a need, describe the missing behavior and your attempted composition in a draft feature request for the person to review and submit, instead of working around it.
- Run your lint, type and test checks. Check the keyboard and pointer paths, accessible names, dismissal and focus return in a browser, because unit tests do not prove visual parity or overlay behavior.
- Report what you verified and any parity you could not confirm.

## 7. Migrate gradually with lint suppressions

This applies when the project enables the `@wordpress/use-recommended-components` rule. It is not part of the plugin's `recommended` preset, so turn it on explicitly in the project's ESLint configuration. For the configuration format, read the **Usage** section of the `README.md` in the installed `@wordpress/eslint-plugin` package.

- Bulk suppressions need ESLint 9.24 or later. Check the installed ESLint version, for example with `npm exec --no -- eslint --version`. If it is older, suggest upgrading ESLint. If the user does not want to upgrade, ask them which of these to do instead, and do not choose for them:
  - Set the rule to `warn` for now and skip the baseline.
  - Migrate the existing usage first, and enable the rule as `error` only after that.
  - Turn the rule off for the files that still use the old components, for example with an `ignores` list or a configuration object for those files, and migrate them later.
- Do not migrate everything at once. Record the existing reports as a baseline with ESLint's bulk suppressions, for example `npm exec --no -- eslint --suppress-rule @wordpress/use-recommended-components`, and commit the generated suppressions file. New code is then checked, while existing code is migrated gradually.
- After you migrate a component, run `npm exec --no -- eslint --prune-suppressions` and commit the reduced suppressions.
- For an intentional early use of a component, follow the rule's inline exceptions guidance: put an `eslint-disable-next-line` comment with a reason above that import specifier, so the other components in the import stay checked. The rule's [documentation](https://github.com/WordPress/gutenberg/blob/trunk/packages/eslint-plugin/docs/rules/use-recommended-components.md) has an example.
