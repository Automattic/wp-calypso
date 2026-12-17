/**
 * @vitest-environment jsdom
 */
import { getStarterPrompt } from '../index';

const FIRST_LINE =
	'Use the WordPress.com connector to copy the neighbourhood-bakery starter site, and help me make it mine.';

describe( 'getStarterPrompt', () => {
	it( 'is one line when the visitor hasn’t typed anything', () => {
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery' } ) ).toBe( FIRST_LINE );
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery', name: ' ', description: '' } ) ).toBe(
			FIRST_LINE
		);
	} );

	it( 'adds the name and description the visitor typed', () => {
		expect(
			getStarterPrompt( {
				slug: 'neighbourhood-bakery',
				name: ' Crumbs ',
				description: 'A bakery in town',
			} )
		).toBe( `${ FIRST_LINE }\n\nSite name: Crumbs\nSite description: A bakery in town` );
	} );

	it( 'adds only what was typed', () => {
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery', description: 'A bakery' } ) ).toBe(
			`${ FIRST_LINE }\n\nSite description: A bakery`
		);
	} );
} );
