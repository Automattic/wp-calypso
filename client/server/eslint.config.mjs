import { restrictedImports } from '@automattic/calypso-eslint-config';
import { defineConfig } from 'eslint/config';
import parent from '../eslint.config.mjs';

export default defineConfig( [
	...parent,
	{
		rules: {
			// The client config keeps only the shared patterns; the server also gets the banned paths.
			'no-restricted-imports': restrictedImports,
		},
	},
] );
