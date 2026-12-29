---
name: wp-package-theme
description: 'Use when styling an interface with WordPress Design System design tokens (`--wpds-*` CSS custom properties), replacing legacy color variables, or using `ThemeProvider` from `@wordpress/theme`. Applies to UIs that load the design tokens stylesheet.'
---

# Style with `@wordpress/theme`

The bundled token reference matches `@wordpress/theme` 5.2.1. If the installed version differs, check token names against `prebuilt/css/design-tokens.css` in the installed package. Use the `wp-package-ui` skill for components.

## Check that the tokens are available

This skill applies only to interfaces that load the design tokens stylesheet, which defines the `--wpds-*` custom properties. Not every section of an app necessarily loads it yet, so check the section you are working on before you use tokens there:

- A standalone app, such as a single-page app outside WordPress, imports `@wordpress/theme/design-tokens.css`.
- An interface inside WordPress relies on the `wp-theme` stylesheet that PHP enqueues, directly or as a dependency of another stylesheet. Do not also import the CSS file there.
- Each iframe or popup window needs the stylesheet in its own document.

`ThemeProvider` does not replace the stylesheet. It sets most color tokens and the shadow tokens when it has a `color` setting, and the cursor token when it has a `cursor` setting, whether set or inherited. Spacing, typography, motion and border tokens, including the radii that `cornerRadius` changes, come only from the stylesheet.

If the section does not load the tokens, do not assume that `--wpds-*` values work there. Tell the user, and follow the section's existing styling approach unless they ask you to set up the tokens.

## Choose tokens

- Prefer a component's props when they already express the styling intent. Use tokens for styles that no component covers.
- Use `--wpds-*` tokens instead of fixed hex colors, pixel font sizes, radii or motion values.
- Pick the token by its semantic role and state, such as the property, the kind of element and the tone, and not by the nearest raw value. Two tokens with the same value in one theme are not interchangeable.
- Do not copy token names from memory. Look them up as described below, and check every token you write.
- Find tokens by searching the bundled reference instead of reading all of it. From this skill's directory, run `grep -i '<terms>' references/tokens.md`, for example `grep -i 'background.*brand' references/tokens.md`. Each matching row has the token name and its meaning.
- Read the bundled [token reference](references/tokens.md) for how to pick a token and for the full list.
- If the project has Stylelint with the `plugin-wpds/no-unknown-ds-tokens` rule for CSS, or ESLint with the `@wordpress/no-unknown-ds-tokens` rule for JavaScript, run them to check the tokens you wrote. Run the project's installed linters, such as `npm exec --no -- stylelint <files>`, and not a bare `npx`. Otherwise, check that the full name appears in the bundled reference, for example with ``grep -c -- '`--wpds-border-radius-md`' references/tokens.md``. Matching the name alone also counts longer tokens that start with it.
- When available, the Design System MCP server's `get_design_tokens` tool returns the same kind of guidance as the bundled reference. The MCP server can describe a later version of the design system than the installed `@wordpress/theme`, so a token it returns may not exist in the installed version. Always confirm each token against the bundled reference or the project's linters, which match the installed package.
- Do not replace every CSS literal. A value that is not a design decision, such as a one-off layout measurement, does not need a token.
- Use `--wp--preset--*` custom properties, not `--wpds-*`, when styling blocks or content previews with the active theme's `theme.json` presets.

## Suggest missing tooling

Check whether the repository has the setup below. If something is missing, suggest it to the user, but do not install or configure it on your own.

- **Linting for token names:** the Stylelint plugins from `@wordpress/theme-build-tools` for CSS, and the `@wordpress/no-unknown-ds-tokens` rule from `@wordpress/eslint-plugin` for JavaScript. They catch tokens that do not exist in the installed version.
- **Token fallbacks at build time:** the build plugins from `@wordpress/theme-build-tools`, for PostCSS, Lightning CSS, esbuild and Vite. They add a fallback value to each `var(--wpds-*)` reference, so styles still render with default values where the stylesheet is not loaded. `@wordpress/build` already applies them. Do not write fallback values by hand instead, because they can drift from the real values.

## Replace legacy styles

- Do not add legacy Sass color variables, such as the `@wordpress/base-styles` palette (`$gray-700`, `$alert-red`, `$white`), or `--wp-admin-*` custom properties. Use the `--wpds-*` equivalent chosen by semantic role.
- When you touch a style that uses a legacy variable, replace it with a token. Check the result in light and dark themes, and nested providers if you use them.

## Use `ThemeProvider`

For `ThemeProvider` props, nesting, light and dark themes, and use across iframes and portals, read the **Theme Provider** section of the `README.md` in the installed `@wordpress/theme` package and follow it.

Tokens follow the DOM tree, not the React tree. A popup that renders through a portal, such as a `Dialog` from `@wordpress/ui`, usually mounts in the document `body`, outside your provider's element. It then gets the stylesheet's default values and not your provider's settings, even though it is inside the provider in React. To theme it, use one of these:

- For the theme of the whole app or page, set `isRoot` on the top-level provider, and on only one provider per document. It also applies the settings to the document root, so portaled popups receive them.
- For the theme of a nested provider, render the portal into a container element inside that provider, for example with the `container` prop of `Dialog.Portal`. `isRoot` on the top-level provider is not enough here, because the popup gets the root theme and not the nested one.
- For your own portal, you can instead wrap the portal's content in a `ThemeProvider` with no settings. It inherits the settings of the provider around it in React and applies them again inside the portal.

`isRoot` reaches only the document that the provider renders into. In an iframe or popup window, load the stylesheet and render a `ThemeProvider` with `isRoot` inside that document.
