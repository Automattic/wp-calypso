/**
 * What `yarn vite-check` lets through, each with the reason.
 */

const DEVELOPMENT_CONDITION =
	'webpack applies the `development` export condition in development builds and `production` in production ones, where it takes the same file as Vite';

export const allowed = {
	// Files where webpack-only code is guarded or deliberate.
	leftovers: {
		'client/components/async-load/index.tsx': '`require` is a prop',
		'client/sections-middleware.js': 'guarded by `typeof module`, for webpack hot reloading',
		'packages/create-calypso-config/src/index.ts': 'guarded by `typeof process`, for the server',
	},
	// `<Vite file> | <webpack file>` in one install, by package path.
	resolvedFiles: {
		'@emotion/cache/dist/emotion-cache.browser.esm.js | @emotion/cache/dist/emotion-cache.browser.development.esm.js':
			DEVELOPMENT_CONDITION,
		'@emotion/css/dist/emotion-css.esm.js | @emotion/css/dist/emotion-css.development.esm.js':
			DEVELOPMENT_CONDITION,
		'@emotion/react/dist/emotion-react.browser.esm.js | @emotion/react/dist/emotion-react.browser.development.esm.js':
			DEVELOPMENT_CONDITION,
		'@emotion/react/jsx-dev-runtime/dist/emotion-react-jsx-dev-runtime.browser.esm.js | @emotion/react/jsx-dev-runtime/dist/emotion-react-jsx-dev-runtime.browser.development.esm.js':
			DEVELOPMENT_CONDITION,
		'@emotion/styled/dist/emotion-styled.browser.esm.js | @emotion/styled/dist/emotion-styled.browser.development.esm.js':
			DEVELOPMENT_CONDITION,
		'@tanstack/react-router/dist/esm/index.js | @tanstack/react-router/dist/esm/index.dev.js':
			DEVELOPMENT_CONDITION,
		'react-slider/dist/es/prod/index.mjs | react-slider/dist/es/dev/index.mjs':
			DEVELOPMENT_CONDITION,
	},
	// Webpack files that become more than one module under Vite, by package path.
	duplicates: {},
	// Package names first-party code imports at more than one version.
	collapses: {},
};
