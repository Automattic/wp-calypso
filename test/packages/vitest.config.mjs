import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

// Workspace packages resolve to their source, as in Jest: CI doesn't build them before the tests.
// The condition lists are spelled out rather than spread from Vite's defaults to leave out
// `module`, which Jest doesn't match either.
const CALYPSO_SRC = 'calypso:src';

// Shared by packages that run their tests on Vitest; each extends it with `mergeConfig`.
export default defineConfig( {
	define: {
		__i18n_text_domain__: JSON.stringify( 'default' ),
	},
	resolve: {
		conditions: [ CALYPSO_SRC, 'browser', 'development' ],
	},
	ssr: {
		resolve: {
			conditions: [ CALYPSO_SRC, 'node', 'development' ],
		},
	},
	test: {
		globals: true,
		include: [ '**/test/*.{js,jsx,ts,tsx}' ],
		exclude: [ ...configDefaults.exclude, '**/dist/**' ],
		// Vitest otherwise cuts `$name` test titles at 40 characters.
		taskTitleValueFormatTruncate: 0,
		// Like Jest, reuse each worker and give every test file a fresh VM context. The default
		// `forks` pool starts a process per file, which more than doubles the run's time.
		pool: 'vmForks',
		vmMemoryLimit: '1.5GB',
		// The same as in build-tools/vite/test.mjs, which says why.
		maxWorkers: '50%',
		setupFiles: [ path.join( import.meta.dirname, 'vitest-setup.ts' ) ],
		server: {
			deps: {
				// Packages that run Node with `--conditions=browser` would otherwise load the browser
				// build of nock's `@mswjs/interceptors`, which lacks the Node interceptors.
				inline: [ 'nock' ],
			},
		},
	},
} );
