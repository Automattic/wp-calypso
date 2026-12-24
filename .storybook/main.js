import { createRequire } from 'node:module';
import path from 'node:path';
import storybookDefaultConfig from '@automattic/calypso-storybook/vite';

const require = createRequire( import.meta.url );
const sharedConfig = require( '../config/_shared.json' );
const devConfig = require( '../config/development.json' );

const storybookConfig = storybookDefaultConfig( {
	stories: [
		'../client/components/**/*.stories.{js,jsx,tsx}',
		'../client/blocks/**/*.stories.{js,jsx,tsx}',
		'../client/dashboard/**/*.stories.{js,jsx,ts,tsx}',
		'../client/my-sites/stats/components/**/*.stories.{js,jsx,tsx}',

		'../packages/design-picker/src/**/*.stories.{ts,tsx}',
		'../packages/domains-table/src/**/*.stories.{js,jsx,ts,tsx}',
		'../packages/help-center/src/**/*.stories.{js,jsx,ts,tsx}',
		'../packages/site-launch-modals/src/**/*.stories.{ts,tsx}',
	],
	aliases: [ { find: /^calypso\//, replacement: path.join( import.meta.dirname, '../client/' ) } ],
} );

const configData = { ...sharedConfig, ...devConfig };

export default {
	...storybookConfig,

	// Storybook's Vite builder would copy Calypso's build output into its own.
	staticDirs: ( dirs ) =>
		dirs.filter( ( { from } ) => from !== path.join( import.meta.dirname, '../public' ) ),

	previewHead: ( head ) => `
		${ head }
			<script>
				window.configData = ${ JSON.stringify( configData ) };
				window.__i18n_text_domain__ = 'default';
			</script>
	`,
};
