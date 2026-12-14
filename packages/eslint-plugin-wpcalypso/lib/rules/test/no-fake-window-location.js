/**
 * @file Disallow replacing `window.location` or writing its URL parts in tests
 * @author Automattic
 * @copyright 2026 Automattic. All rights reserved.
 * See LICENSE.md file in root directory for full license.
 */

import { RuleTester } from 'eslint';
import plugin from '../../..';
import rule from '../../../lib/rules/no-fake-window-location';
const tsParser = require( '@typescript-eslint/parser' );

const errors = [ { message: rule.ERROR_MESSAGE } ];

new RuleTester( {
	languageOptions: { ecmaVersion: 2022, sourceType: 'module', parser: tsParser },
} ).run( 'no-fake-window-location', plugin.rules[ 'no-fake-window-location' ], {
	valid: [
		"vi.spyOn( browserLocation, 'assign' );",
		"window.location.hash = '#section';",
		"const location = { pathname: '' }; location.pathname = '/local-object';",
		"const window = { location: {} }; window.location.href = '/local-window';",
		"vi.spyOn( window, 'open' );",
	],
	invalid: [
		{ code: "Object.defineProperty( window, 'location', { value: {} } );", errors },
		{ code: "Object.defineProperty( global.window, 'location', { value: {} } );", errors },
		{ code: "Reflect.deleteProperty( globalThis, 'location' );", errors },
		{ code: 'delete ( window as any ).location;', errors },
		{ code: 'window.location = { href: "x" } as any;', errors },
		{ code: "window.location.href = 'https://example.com/';", errors },
		{ code: "vi.stubGlobal( 'location', {} );", errors },
		{ code: "location.href = '/setup';", errors },
		{ code: "global.document.location.search = '?a=1';", errors },
		{ code: "vi.spyOn( window, 'location', 'get' );", errors },
		{ code: "vi.spyOn( window.location, 'assign' );", errors },
	],
} );
