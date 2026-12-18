import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';

// The framework is installed in this package's node_modules, which Storybook (hoisted to the
// repo root) can't see from its own location.
const getAbsolutePath = ( value ) =>
	dirname( fileURLToPath( import.meta.resolve( `${ value }/package.json` ) ) );

const config = {
	stories: [ '../src/**/*.stories.@(js|jsx|ts|tsx)', '../src/**/*.mdx' ],
	addons: [ '@storybook/addon-a11y', '@storybook/addon-docs' ],
	storySorts: [ { order: [ 'Docs', '*' ], method: 'alphabetical' } ],
	framework: {
		name: getAbsolutePath( '@storybook/react-vite' ),
		options: {},
	},
	typescript: {
		check: false,
		// `typescript` is TypeScript 6, kept for tools that need its API. Docgen reads types with TypeScript 7.
		docgenSpecifier: '@typescript/native',
	},
	async viteFinal( config ) {
		return mergeConfig( config, {
			css: {
				modules: {
					localsConvention: 'camelCaseOnly',
					generateScopedName: '[name]__[local]___[hash:base64:5]',
				},
			},
			optimizeDeps: {
				include: [ 'react', 'react-dom', 'react/jsx-dev-runtime', '@mdx-js/react' ],
			},
			define: {
				global: 'globalThis',
			},
		} );
	},
};

export default config;
