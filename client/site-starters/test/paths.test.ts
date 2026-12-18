import { isStarterPagePath } from '../paths';

describe( 'isStarterPagePath', () => {
	it.each( [
		'/starters/design-studio',
		'/es/starters/design-studio',
		'/starters/design-studio/',
	] )( 'is true for a starter page: %s', ( path ) =>
		expect( isStarterPagePath( path ) ).toBe( true )
	);

	it( 'ignores a query or hash', () => {
		expect( isStarterPagePath( '/starters/design-studio?ref=home#about' ) ).toBe( true );
	} );

	it.each( [
		'/starters',
		'/starters/',
		'/es/starters',
		'/starters/category/portfolio',
		'/starters/category',
		'/themes/design-studio',
		'',
		undefined,
		null,
	] )( 'is false elsewhere: %s', ( path ) => expect( isStarterPagePath( path ) ).toBe( false ) );
} );
