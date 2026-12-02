# Hosting features MCP App

Build the app with `yarn workspace @automattic/hosting-features-mcp-app build`. The build creates
`dist/hosting-activation.html`, with JavaScript and CSS inlined for an MCP Apps `ui://` resource.
The MCP server serves that file and continues to own tool registration, eligibility, and all
site-changing operations.

The entry uses the shared `HostingFeaturesActivationCard` from Agents Manager. It receives the
review tool result from the host, calls the existing prepare, start, and status tools through the
MCP Apps client, and polls while activation is in progress. The site ID stays in the controller and
is never shown in the card. Do not treat the checkbox as server authorization: prepare and start
must recheck the site, owner, addresses, and confirmation token.

This app is a build artifact for the follow-up server integration. It is not deployed or registered
by this Calypso PR alone.
