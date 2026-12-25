# Agenttic UI

## Package layout and publishing

- This package is published to npm for consumers outside this repo, and its published artifact shape is a contract with them. It keeps a non-standard layout (vite-built, ESM-only, flat `dist/`, no `calypso:src`): read the Development and Releasing sections in [the client README](../agenttic-client/README.md) before restructuring or publishing.

## Dependencies

- A dependency that no workspace outside `agents-manager`, `agenttic-client` and `agenttic-ui` declares MUST go in the Agent rule's `matchPackageNames` in `renovate.json5`, so its updates reach the Agent team, unless Renovate updates it in a repo-wide group, such as `@storybook/*`. Remove it there once none of these packages declares it, or a workspace outside them starts using it.
