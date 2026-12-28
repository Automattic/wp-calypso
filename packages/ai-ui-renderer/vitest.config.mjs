import { mergeConfig } from 'vitest/config';
import base from '../../test/packages/vitest.config.mjs';

export default mergeConfig( base, {
	test: {
		environment: 'jsdom',
		include: [ 'src/**/__tests__/*.{js,jsx,ts,tsx}' ],
		setupFiles: [
			'../../test/packages/match-media.mjs',
			'../../test/packages/resize-observer.mjs',
			'./vitest-setup.js',
		],
	},
} );
