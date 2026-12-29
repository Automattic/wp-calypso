#!/bin/bash

set -e

# The CI Unit tests build skips the full `build-packages` postinstall step
# because Vitest and tsc resolve workspace packages from source. Only four
# packages need pre-compilation:
#
# - agenttic-ui: tests import its built `dist/index.css`, and the agents-manager
#   PostCSS test reads that real stylesheet. The build downloads translation
#   files from translate.wordpress.com.
# - calypso-color-schemes: generates the CSS the Storybook smoke tests import,
#   which can't be resolved from raw source.
# - agenttic-client: `yarn vite-check` resolves it from `dist/`, as webpack does,
#   since it has no `calypso:src`.
# - create-calypso-config: `yarn vite-check` loads `client/webpack.config.js`
#   for its resolver, and that requires the server config in Node.
#
yarn workspace @automattic/calypso-color-schemes run prepare
yarn workspace @automattic/create-calypso-config run build
# Vite only bundles their JavaScript, so skip emitting type declarations: the type check does that.
yarn workspace @automattic/agenttic-client run build:js
yarn workspace @automattic/agenttic-ui run build:js
