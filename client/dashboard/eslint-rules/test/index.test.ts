/**
 * @vitest-environment node
 */
import path from 'node:path';
import { RuleTester } from 'eslint';
import plugin from '../index.mjs';

const dashboardDir = path.resolve( import.meta.dirname, '../..' );
const testFile = ( folder: string ) => path.join( dashboardDir, folder, 'test/example.test.js' );

const ruleTester = new RuleTester( {
	languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
} );

ruleTester.run( 'no-banned-module-mocks', plugin.rules![ 'no-banned-module-mocks' ], {
	valid: [
		"vi.mock( '@wordpress/data' );",
		"vi.mock( '@automattic/api-core-next' );",
		"vi.mock( '@wordpress/i18n-tools' );",
		"vi.mock( '@tanstack/react-query-persist-client' );",
		'vi.mock( moduleName );',
	],
	invalid: [
		{
			code: "vi.mock( '@automattic/api-core' );",
			errors: [ { messageId: 'apiCoreMock' } ],
		},
		{
			code: "vi.mock( '@automattic/api-core/src/site-scan' );",
			errors: [ { messageId: 'apiCoreMock' } ],
		},
		{
			code: "vi.doMock( import( '@automattic/api-core' ) );",
			errors: [ { messageId: 'apiCoreMock' } ],
		},
		{
			code: 'vi.mock( `@automattic/api-core` );',
			errors: [ { messageId: 'apiCoreMock' } ],
		},
		{
			code: "vi.importMock( '@wordpress/i18n' );",
			errors: [ { messageId: 'i18nMock' } ],
		},
		{
			code: "vi.mock( '@tanstack/react-query' );",
			errors: [ { messageId: 'queryMock', data: { module: '@tanstack/react-query' } } ],
		},
		{
			code: "vi.mock( '@automattic/api-queries' );",
			errors: [ { messageId: 'queryMock', data: { module: '@automattic/api-queries' } } ],
		},
	],
} );

ruleTester.run( 'no-router-mocks', plugin.rules![ 'no-router-mocks' ], {
	valid: [
		{ code: "vi.mock( '@tanstack/react-router-devtools' );", filename: testFile( 'app' ) },
		{
			code: "vi.mock( '../../components/router-link-button' );",
			filename: testFile( 'app' ),
		},
		{
			code: "vi.mock( '../../../utils/is-dashboard-backport' );",
			filename: testFile( 'app/router' ),
		},
	],
	invalid: [
		{ code: "vi.mock( '@tanstack/react-router' );", filename: testFile( 'app' ) },
		{ code: "vi.mock( '../router' );", filename: testFile( 'app' ) },
		{ code: "vi.mock( '../../app/router/sites' );", filename: testFile( 'domains' ) },
		{ code: "vi.mock( '../sites' );", filename: testFile( 'app/router' ) },
		{ code: "vi.mock( 'calypso/dashboard/app/router/sites' );", filename: testFile( 'sites' ) },
		{ code: "vi.mock( '../route' );", filename: testFile( 'app-dotcom/routes/plugins' ) },
		{
			code: "vi.mock( '../../../app-dotcom/routes/tree' );",
			filename: testFile( 'plugins/a' ),
		},
	].map( ( test ) => ( { ...test, errors: [ { messageId: 'routerMock' } ] } ) ),
} );

ruleTester.run( 'no-skipped-test-file', plugin.rules![ 'no-skipped-test-file' ], {
	valid: [
		'export const fixture = { ID: 1 };',
		'const it = [ 1 ][ Symbol.iterator ](); export const first = it.next().value;',
		'function test() {} test();',
	],
	invalid: [
		"describe( 'a', () => { test( 'b', () => {} ); test( 'c', () => {} ); } );",
		"test.concurrent.each( [ 1 ] )( 'case %s', () => {} );",
		"test.each`a\n${ 1 }`( 'case $a', () => {} );",
		"it.skip( 'x', () => {} );",
		"import { test } from 'vitest'; test( 'x', () => {} );",
	].map( ( code ) => ( { code, errors: [ { messageId: 'skipped' } ] } ) ),
} );

const sourceFile = ( file: string ) => path.join( dashboardDir, file );

ruleTester.run( 'import-order', plugin.rules![ 'import-order' ], {
	valid: [
		{ code: "import '../../domains/utils';", filename: sourceFile( 'sites/overview/index.tsx' ) },
		{ code: "import '../emails/types';", filename: sourceFile( 'domains/index.ts' ) },
		{ code: "import '../../app/router';", filename: sourceFile( 'utils/foo/index.ts' ) },
		{ code: "import '../sites/types';", filename: sourceFile( 'app/sidebar.tsx' ) },
		{ code: "import '../../sites/types';", filename: sourceFile( 'eslint-rules/x.mjs' ) },
		{
			code: "import '../../../app-dotcom';",
			filename: sourceFile( 'app-dotcom/routes/a/index.tsx' ),
		},
		{ code: "import 'calypso/sites/foo';", filename: sourceFile( 'sites/a/index.tsx' ) },
		{ code: "import '@automattic/api-core';", filename: sourceFile( 'utils/a.ts' ) },
		{ code: 'import( moduleName );', filename: sourceFile( 'utils/a.ts' ) },
		{
			code: "import { aRoute } from '../../app-dotcom/routes/a/route';",
			filename: sourceFile( 'domains/a/index.tsx' ),
		},
		{
			code: "import { createARoutes } from '../../../app-dotcom/routes/tree';",
			filename: sourceFile( 'sites/a/test/x.test.ts' ),
		},
	],
	invalid: [
		{ code: "import '../../plugins/types';", filename: sourceFile( 'sites/overview/index.tsx' ) },
		{ code: "export * from '../sites/types';", filename: sourceFile( 'utils/index.ts' ) },
		{ code: "export { a } from '../agency/a';", filename: sourceFile( 'plugins/index.ts' ) },
		{ code: "import( '../../sites/modal' );", filename: sourceFile( 'domains/list/actions.tsx' ) },
		{ code: "import 'calypso/dashboard/app-a4a';", filename: sourceFile( 'app-dotcom/index.ts' ) },
		{
			code: "import '../../../app-dotcom/routes';",
			filename: sourceFile( 'sites/a/test/x.test.ts' ),
		},
		{
			code: "import '../../app-dotcom/routes/a';",
			filename: sourceFile( 'domains/a/index.tsx' ),
		},
	].map( ( test ) => ( { ...test, errors: [ { messageId: 'upward' } ] } ) ),
} );
