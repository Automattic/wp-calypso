import { fileURLToPath } from 'node:url';
import storybookDefaultConfig from '@automattic/calypso-storybook';

export default storybookDefaultConfig( {
	webpackAliases: {
		// Serves the API fixtures in `src/fixtures` to wpcomRequest() calls, such as the one in usePlans.
		[ 'wpcom-proxy-request' ]: fileURLToPath(
			import.meta.resolve( '../src/__mocks__/wpcom-proxy-request.js' )
		),
	},
} );
