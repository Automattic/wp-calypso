import { findModuleReference } from '../find-module-reference';

describe( 'findModuleReference()', () => {
	const references = [
		'packages/agents-manager/src/utils/credits-access.ts',
		'packages/agents-manager/src/utils/credits.ts',
		'packages/agents-manager/src/components/credits-meter/index.tsx',
		'client/lib/example.js',
	];

	test( 'Matches a package module to its own file when a sibling shares its name as a prefix', () => {
		expect(
			findModuleReference( '../../packages/agents-manager/src/utils/credits.ts', references )
		).toBe( 'packages/agents-manager/src/utils/credits.ts' );
	} );

	test( 'Matches a built package module to its source file', () => {
		expect(
			findModuleReference(
				'packages/agents-manager/dist/esm/components/credits-meter/index.js',
				references
			)
		).toBe( 'packages/agents-manager/src/components/credits-meter/index.tsx' );
	} );

	test( 'Finds nothing for a package module without strings', () => {
		expect(
			findModuleReference( '../../packages/agents-manager/src/utils/credits-tracks.ts', references )
		).toBeUndefined();
	} );

	test( 'Returns a module outside packages as it is, relative to the project root', () => {
		expect( findModuleReference( '../../client/lib/example.js', references ) ).toBe(
			'client/lib/example.js'
		);
	} );
} );
