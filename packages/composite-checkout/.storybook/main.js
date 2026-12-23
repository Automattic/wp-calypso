import { join } from 'node:path';
import storybookDefaultConfig from '@automattic/calypso-storybook/vite';

export default storybookDefaultConfig( {
	stories: [ '../demo' ],
	aliases: {
		'@automattic/composite-checkout': join( import.meta.dirname, '../src/public-api.ts' ),
	},
} );
