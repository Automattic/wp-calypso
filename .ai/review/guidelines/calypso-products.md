`@automattic/calypso-products` is frozen (see `packages/calypso-products/AGENTS.md`). It duplicates product
data the backend already owns. A new import of it, or a new file or export in it, is a `medium` finding:
suggest backend-driven data, such as a query from `@automattic/api-queries`. Existing imports the PR moves,
touches or removes are not a finding.
