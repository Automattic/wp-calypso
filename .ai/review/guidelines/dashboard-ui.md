UI rules for the Dashboard are in `client/dashboard/docs/ui-components.md`,
`client/dashboard/docs/typography-and-copy.md`, `client/AGENTS.md` (Components and Styles) and the dark
mode section of `client/dashboard/AGENTS.md`.

- Use `@wordpress/components` and the Dashboard's own components: `VStack`/`HStack` for layout, `Text` and
  `Heading`, the local `Card`. A raw `div`, `p` or `span` with layout CSS is usually one of these.
- Don't restyle core components through `.components-*` selectors, tag selectors or classes. Use the
  component's props or variants (for example `Badge` `intent`).
- No DataViews or DataForm hacks; raise it upstream instead.
- Loading states use `TextBlur`, `TextSkeleton` or `CalloutSkeleton`, not spinners, except where a
  DataViews field already uses a spinner.
- Colours come from tokens (`--wpds-*`, `--dashboard-*`, `--wp-components-*`, `--color-*`). Brand logos and
  values copied from a theme can keep literal colours.
- Dark mode comes from `--wpds-*` tokens. Flag new `when-dark-theme` blocks, `:root[data-theme='dark']`
  rules and hex colours; a light colour in a component the Dashboard doesn't own is mapped in
  `app/wp-components-overrides.scss` or `app/_dark-theme.scss`.
- Accessibility: focus must land somewhere sensible after an item is removed or a view remounts; repeated
  buttons need distinct accessible names; one radio group per choice, not per row; no block elements
  inside `<button>`; motion respects `prefers-reduced-motion`.
- Every class a component renders has its stylesheet imported.

A broken interaction or an inaccessible control is `medium` or `high`; a token or component swap is `low`.
