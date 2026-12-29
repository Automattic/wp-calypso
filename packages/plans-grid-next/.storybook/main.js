import { join } from 'node:path';
import storybookDefaultConfig from '@automattic/calypso-storybook/vite';

export default storybookDefaultConfig( {
	aliases: [
		// Serves the API fixtures in `src/fixtures` to wpcomRequest() calls, such as the one in usePlans.
		{
			find: /^wpcom-proxy-request$/,
			replacement: join( import.meta.dirname, '../src/__mocks__/wpcom-proxy-request.js' ),
		},
	],
} );
