/**
 * @file Disallow hand-written fallback values for design tokens
 * @author Automattic
 * @copyright 2026 Automattic. All rights reserved.
 * See LICENSE.md file in root directory for full license.
 */

//------------------------------------------------------------------------------
// Requirements
//------------------------------------------------------------------------------

import { RuleTester } from 'eslint';
import plugin from '../../..';

//------------------------------------------------------------------------------
// Tests
//------------------------------------------------------------------------------

/* eslint-disable wpcalypso/no-token-fallback-values, @wordpress/no-ds-tokens, @wordpress/no-unknown-ds-tokens */

const error = ( token ) => ( { messageId: 'noFallback', data: { token } } );

const ruleTester = new RuleTester( {
	languageOptions: {
		ecmaVersion: 2022,
		sourceType: 'module',
		parserOptions: { ecmaFeatures: { jsx: true } },
	},
} );

ruleTester.run( 'no-token-fallback-values', plugin.rules[ 'no-token-fallback-values' ], {
	valid: [
		"const color = 'var( --wpds-color-stroke-focus )';",
		"const padding = 'var(--wpds-dimension-gap-sm) var(--wpds-dimension-gap-md)';",
		"const mix = 'color-mix(in srgb, var(--wpds-color-stroke-focus), #fff)';",
		// Other custom properties keep their fallbacks, and a token can be one.
		"const color = 'var( --color-text, #000 )';",
		"const color = 'var( --color-text, var( --wpds-color-foreground-content-neutral ) )';",
		"const style = { '--wpds-dimension-gap-sm': '8px' };",
	],

	invalid: [
		{
			code: "const color = 'var( --wpds-color-stroke-focus, #3858e9 )';",
			errors: [ error( '--wpds-color-stroke-focus' ) ],
		},
		{
			code: '<Text weight="var(--wpds-typography-font-weight-emphasis, 600)" />;',
			errors: [ error( '--wpds-typography-font-weight-emphasis' ) ],
		},
		{
			code: "const padding = 'var(--wpds-dimension-gap-sm, 8px) var(--wpds-dimension-gap-md, 12px)';",
			errors: [ error( '--wpds-dimension-gap-sm' ), error( '--wpds-dimension-gap-md' ) ],
		},
		{
			code: 'const color = `var( --wpds-color-stroke-focus, ${ color } )`;',
			errors: [ error( '--wpds-color-stroke-focus' ) ],
		},
		{
			code: 'const gap = `var( --wpds-dimension-gap-${ size }, ${ fallback } )`;',
			errors: [ { messageId: 'noDynamicFallback', data: { token: '--wpds-dimension-gap-${…}' } } ],
		},
		{
			code: 'const Box = styled.div`\n\tcolor: var(\n\t\t--wpds-color-stroke-focus,\n\t\tred\n\t);\n`;',
			errors: [ error( '--wpds-color-stroke-focus' ) ],
		},
	],
} );
