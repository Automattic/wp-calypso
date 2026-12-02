# Hosting features activation card

`HostingFeaturesActivationCard` presents the address change, redirect, prerequisites, warnings,
acknowledgment and activation progress. It accepts a preview, a plain-language phase and an
`onActivate` callback. The host owns eligibility checks, status polling, and the activation request.

The callback receives the two addresses the person acknowledged. A host must recheck the site,
owner and addresses before changing anything; the UI acknowledgment alone is not authorization.
The component never displays a numeric site ID or raw transfer status.
Unmet `prerequisites` and the host's `disabled` prop both prevent activation.
Hosts should pass canonical display addresses, without schemes or trailing slashes, so the address
comparison reflects an actual change.

Import from `@automattic/agents-manager/hosting-features-activation-card` so the card and its styles
are included only in the host that uses them.
An MCP App bundle that uses the built package must compile the imported SCSS and define the
`__i18n_text_domain__` global, as other Agents Manager builds do.

This first change adds the shared view only. A later Agents Manager catalog adapter and a bundled
MCP App entry can both render it. Until those adapters exist, no activation route uses the component.
