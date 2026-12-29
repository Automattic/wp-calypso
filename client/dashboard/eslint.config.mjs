import { fixupRule } from '@eslint/compat';
import vitest from '@vitest/eslint-plugin';
import { defineConfig } from 'eslint/config';
import jest from 'eslint-plugin-jest';
import reactPlugin from 'eslint-plugin-react';
import parent from '../eslint.config.mjs';
import dashboardRules from './eslint-rules/index.mjs';

const snackbarMetaRestriction = {
	// Spreading an api-queries factory and then setting `meta` replaces the
	// whole object, dropping the factory's `meta.statId`.
	selector: "Property[key.name='meta'] > ObjectExpression > Property[key.name='snackbar']",
	message:
		'Setting `meta.snackbar` by hand drops the mutation’s `meta.statId`. Use `withSnackbar()` from app/snackbars/with-snackbar instead.',
};

const handWrittenNoticeRestriction = {
	selector:
		'Property[key.name=/^on(Success|Error)$/] CallExpression:matches([callee.name=/^create(Success|Error)Notice$/], [callee.property.name=/^create(Success|Error)Notice$/])',
	message:
		"Show mutation notices with `withSnackbar()` from app/snackbars/with-snackbar: callbacks passed to `mutate()` don't run if the component unmounts first. Its doc comment covers actions, ids, per-call-site notices and messages built from the result. Disable this rule only when another caller runs the same mutation through `mutateAsync()` and shows its own notice, or the notice waits for something after the mutation settles, and say which.",
};

const testTeardownRestrictions = [
	{
		selector:
			"CallExpression[callee.name='afterEach'] CallExpression[callee.object.name='nock'][callee.property.name='cleanAll'], CallExpression[callee.name='afterEach'] > MemberExpression[object.name='nock'][property.name='cleanAll']",
		message:
			'The test setup already calls `nock.cleanAll()` after each test, once the requests the test left running have been matched. Calling it in `afterEach` clears the mocks before that.',
	},
	{
		selector:
			"ImportDeclaration[source.value='@automattic/api-queries'] > ImportSpecifier[imported.name='queryClient']",
		message:
			'Import the shared `queryClient` from test-utils in tests. It clears the client before each test.',
	},
	{
		selector:
			"CallExpression[callee.name='afterEach'] CallExpression[callee.property.name=/^(clear|removeItem)$/]:matches([callee.object.name=/^(local|session)Storage$/], [callee.object.property.name=/^(local|session)Storage$/])",
		message:
			'Clear storage in `beforeEach` instead. The component is still mounted during a test file’s `afterEach`, so it can see the empty storage and, for example, request its ExPlat assignment again with no mock.',
	},
];

export default defineConfig( [
	...parent,
	{
		name: 'calypso/dashboard',
		plugins: { dashboard: dashboardRules },
		rules: {
			'wpcalypso/no-conditional-text-nodes-with-siblings': 'error',
			'wpcalypso/no-return-text-nodes': 'error',
			// The Dashboard is styled with the WordPress Design System.
			'@wordpress/no-ds-tokens': 'off',
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [
								'calypso/*',
								// Allowed: calypso/data/data-center
								// Allowed: calypso/data/php-versions
								'!calypso/data',
								'calypso/data/*',
								'!calypso/data/data-center',
								'!calypso/data/php-versions',
								// Allowed: calypso/lib/bilmur-spa/module
								// Allowed: calypso/lib/explat
								// Allowed: calypso/lib/color-scheme/* (leaf modules, not the barrel)
								// Allowed: calypso/lib/interval/use-interval (temporary)
								// Allowed: calypso/lib/load-dev-helpers
								// Allowed: calypso/lib/logstash
								// Allowed: calypso/lib/wp
								'!calypso/lib',
								'calypso/lib/*',
								'!calypso/lib/bilmur-spa',
								'calypso/lib/bilmur-spa/*',
								'!calypso/lib/bilmur-spa/module',
								'!calypso/lib/color-scheme',
								'!calypso/lib/explat',
								'!calypso/lib/interval',
								// Allowed: calypso/lib/use-site-launch-gating-variant (temporary)
								'!calypso/lib/use-site-launch-gating-variant',
								'!calypso/lib/load-dev-helpers',
								'!calypso/lib/logstash',
								// Allowed: calypso/lib/promotions (temporary, Black Friday 2026)
								'!calypso/lib/promotions',
								'!calypso/lib/version-compare',
								'!calypso/lib/wp',
								// Allowed: calypso/assets/icons
								// Allowed: calypso/assets/images
								'!calypso/assets',
								'calypso/assets/*',
								'!calypso/assets/icons',
								'!calypso/assets/images',
								// Please do not add exceptions which pull in Calypso code/concepts.
								// See docs/package-imports.md for policy.
							],
							message: 'Importing from calypso/ is not allowed in the dashboard folder.',
						},
						{
							group: [
								'@automattic/*',
								'!@automattic/api-core',
								'!@automattic/api-queries',
								'!@automattic/calypso-analytics',
								'!@automattic/calypso-config',
								'!@automattic/calypso-sentry',
								'!@automattic/calypso-support-session',
								'!@automattic/charts',
								'!@automattic/components',
								'@automattic/components/*',
								'!@automattic/components/src',
								'@automattic/components/src/*',
								'!@automattic/components/src/circular-progress-bar',
								'!@automattic/components/src/summary-button',
								'!@automattic/components/src/breadcrumbs',
								'!@automattic/components/src/breadcrumbs/types',
								'!@automattic/components/src/logos',
								'!@automattic/components/src/resurrected-welcome-modal',
								'!@automattic/components/src/experience-control',
								'!@automattic/components/src/static-site-import-progress',
								'!@automattic/components/src/wordpress-wordmark',
								'!@automattic/domain-search',
								'!@automattic/domains-table',
								'!@automattic/domains-table/src/utils/*',
								'!@automattic/generate-password',
								'!@automattic/help-center',
								'!@automattic/agents-manager',
								'!@automattic/i18n-utils',
								'!@automattic/languages',
								'!@automattic/language-picker',
								'!@automattic/load-script',
								'!@automattic/mini-cart',
								'!@automattic/number-formatters',
								'!@automattic/newsletter-urls',
								'!@automattic/onboarding',
								'@automattic/onboarding/*',
								'!@automattic/onboarding/src',
								'@automattic/onboarding/src/*',
								'!@automattic/onboarding/src/utils',
								'@automattic/onboarding/src/utils/*',
								'!@automattic/onboarding/src/utils/email-validation',
								'!@automattic/search',
								'!@automattic/calypso-stripe',
								'!@automattic/calypso-url',
								'!@automattic/composite-checkout',
								'!@automattic/shopping-cart',
								'!@automattic/ui',
								'!@automattic/urls',
								'!@automattic/js-utils',
								'!@automattic/survicate',
								'!@automattic/viewport',
								'!@automattic/browser-data-collector',
								'!@automattic/omnibar',
								'!@automattic/site-launch-modals',
								// Please do not add exceptions which pull in Calypso code/concepts.
								// See docs/package-imports.md for policy.
							],
							message: 'Importing from @automattic/ is not allowed in the dashboard folder.',
						},
						{
							group: [ 'calypso/lib/color-scheme/classic-provider' ],
							message:
								'Dashboard must use the query-backed color scheme provider, not the Classic Redux provider.',
						},
					],
					paths: [
						{
							name: '@automattic/agents-manager',
							message:
								'Import the file you need from @automattic/agents-manager/src, or load the package with import().',
						},
						{
							name: '@automattic/calypso-analytics',
							importNames: [
								'recordTracksEvent',
								'recordTracksPageView',
								'recordTracksPageViewWithPageParams',
							],
							message:
								'Please import { useAnalytics } from client/dashboard/app/analytics instead.',
						},
						{
							name: 'calypso/lib/color-scheme',
							message:
								'Import from the leaf modules (e.g. calypso/lib/color-scheme/shared) instead. The barrel pulls the Classic Redux provider and calypso/state into the dashboard.',
						},
						{
							name: '@automattic/components',
							message:
								'Do not import from the barrel file. Use specific imports like @automattic/components/src/summary-button instead. This prevents the entire package being bundled into the dashboard.',
						},
						{
							name: '@automattic/onboarding',
							message:
								'Do not import from the barrel file. Only @automattic/onboarding/src/utils/email-validation is allowed in the dashboard; the rest of the package carries Calypso onboarding concepts.',
						},
						{
							name: 'i18n-calypso',
							message:
								'Please use the @wordpress/i18n package instead of the i18n-calypso package.',
						},
						{
							name: 'moment',
							message: 'Please use date-fns instead of moment.',
						},
						{
							name: '@wordpress/components',
							importNames: [
								'Card',
								'CardBody',
								'CardDivider',
								'CardHeader',
								'CardFooter',
								'CardMedia',
							],
							message:
								'Use local components exported from client/dashboard/components/card instead.',
						},
						{
							name: '@tanstack/react-router',
							importNames: [ 'redirect' ],
							message:
								'Use dashboardRedirect from client/dashboard/app/router/redirect instead. It disables view transitions on redirects.',
						},
						{
							name: '@wordpress/element',
							importNames: [
								'useState',
								'useEffect',
								'useCallback',
								'useMemo',
								'useRef',
								'useLayoutEffect',
								'useContext',
								'useReducer',
								'useDebugValue',
								'useImperativeHandle',
								'useSyncExternalStore',
								'useId',
								'useDeferredValue',
								'useTransition',
								'useInsertionEffect',
								'memo',
								'forwardRef',
								'createRef',
								'createContext',
								'lazy',
								'Suspense',
								'StrictMode',
								'Fragment',
								'createElement',
								'cloneElement',
								'isValidElement',
								'Children',
							],
							// The dashboard has a hard dependency on React (unlike Gutenberg,
							// where `@wordpress/element` is from), so we can depend directly
							// on the `react` package. Some imports are still needed from
							// `@wordpress/element` (e.g. `createInterpolateElement`).
							message: 'Import React primitives from "react" instead of "@wordpress/element".',
						},
					],
				},
			],
			'@tanstack/query/exhaustive-deps': 'error',
			'dashboard/import-order': 'error',
			'no-restricted-syntax': [ 'error', snackbarMetaRestriction, handWrittenNoticeRestriction ],
		},
	},
	{
		name: 'calypso/dashboard/tsx-only-for-jsx',
		files: [ '**/*.ts', '**/*.tsx' ],
		// Code blocks in Markdown docs are linted as virtual `.tsx` files.
		ignores: [ '**/*.md/**' ],
		plugins: {
			// The upstream rule still calls `context.getFilename()`, which ESLint 10 removed.
			'dashboard-react': {
				rules: {
					'jsx-filename-extension': fixupRule( reactPlugin.rules[ 'jsx-filename-extension' ] ),
				},
			},
		},
		rules: {
			'dashboard-react/jsx-filename-extension': [
				'error',
				{ extensions: [ '.tsx' ], allow: 'as-needed' },
			],
		},
	},
	{
		name: 'calypso/dashboard/vitest',
		files: [ '**/test/**/*.{js,jsx,ts,tsx}', 'test-utils/**/*.{ts,tsx}' ],
		plugins: { vitest, 'dashboard-tests': dashboardRules },
		rules: {
			...Object.fromEntries(
				Object.keys( jest.rules ).map( ( rule ) => [ `jest/${ rule }`, 'off' ] )
			),
			...vitest.configs.recommended.rules,
			'vitest/consistent-test-it': [ 'error', { fn: 'test', withinDescribe: 'test' } ],
			'no-restricted-globals': [
				'error',
				{
					name: 'jest',
					message: 'The Dashboard tests run on Vitest. Use `vi` from `vitest` instead.',
				},
			],
			'dashboard-tests/no-banned-module-mocks': 'error',
			'dashboard-tests/no-router-mocks': 'error',
		},
	},
	{
		name: 'calypso/dashboard/vitest/teardown',
		files: [ '**/test/**/*.{js,jsx,ts,tsx}' ],
		rules: {
			'no-restricted-syntax': [
				'error',
				snackbarMetaRestriction,
				handWrittenNoticeRestriction,
				...testTeardownRestrictions,
			],
		},
	},
	{
		name: 'calypso/dashboard/vitest/skipped-test-files',
		// The files under `test/` that test/dashboard/vitest.config.mts doesn't include.
		files: [ '**/test/**/*.{js,jsx,ts,tsx}' ],
		ignores: [ '**/test/*.test.{js,jsx,ts,tsx}' ],
		rules: {
			'dashboard-tests/no-skipped-test-file': 'error',
		},
	},
	{
		name: 'calypso/dashboard/vitest/router-mock-exceptions',
		// These files mocked the router before it was banned. This list should only shrink:
		// to take a file off it, build the real route tree, as the `routerMock` lint message explains.
		files: [
			'agency/referrals/components/new-referral-feedback/test/index.test.tsx',
			'agency/referrals/components/new-referral-notice/test/index.test.tsx',
			'agency/products/components/cart-menu/test/index.test.tsx',
			'app-a4a/routes/referral-checkout/test/index.test.tsx',
			'app-a4a/routes/sites/site/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/diagnostics/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/dns/add/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/dns/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/forwarding/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/glue-records/test/index.test.tsx',
			'app-dotcom/routes/domains/domain/test/index.test.tsx',
			'app-dotcom/routes/domains/test/index.test.tsx',
			'app-dotcom/routes/emails/test/index.test.tsx',
			'app-dotcom/routes/me/billing/purchases/purchase/cancel/test/index.test.tsx',
			'app-dotcom/routes/me/billing/purchases/test/index.test.tsx',
			'app-dotcom/routes/sites/site/backups/test/index.test.tsx',
			'app-dotcom/routes/sites/site/domains/test/index.test.tsx',
			'app-dotcom/routes/sites/site/settings/repositories/connect/test/index.test.tsx',
			'app-dotcom/routes/sites/site/settings/repositories/manage/deployment/test/index.test.tsx',
			'app/test/layout.test.tsx',
			'billing/purchase-cancellation/components/cancel-purchase-form/test/index.test.tsx',
			'billing/purchase-status/components/purchase-notice/test/index.test.tsx',
			'domains/components/domain-sidebar/test/index.test.tsx',
			'domains/overview/components/danger-zone/test/index.test.tsx',
			'sites/activity/components/activity-logs-dataviews/test/index.test.tsx',
			'sites/migration/components/started-difm-content-info/test/index.test.tsx',
			'sites/staging-site/components/staging-site-delete-modal/test/index.test.tsx',
		],
		rules: {
			'dashboard-tests/no-router-mocks': 'off',
		},
	},
] );
