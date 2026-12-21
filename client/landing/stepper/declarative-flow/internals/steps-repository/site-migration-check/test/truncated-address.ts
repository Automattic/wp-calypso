import { truncateMiddle } from '../truncated-address';

const fitsIn = ( length: number ) => ( text: string ) => text.length <= length;

describe( 'truncateMiddle', () => {
	it( 'leaves an address that fits alone', () => {
		expect( truncateMiddle( 'example.com', fitsIn( 11 ) ) ).toBe( 'example.com' );
	} );

	it( 'keeps as much of the start as fits, and the last 10 characters', () => {
		expect( truncateMiddle( 'shop.example-long-name.co.uk', fitsIn( 20 ) ) ).toBe(
			'shop.exam…name.co.uk'
		);
	} );

	it( 'drops punctuation the cut would leave beside the ellipsis', () => {
		// Room for five characters of the start would end on "shop.", and two on "my-".
		expect( truncateMiddle( 'shop.example-long-name.co.uk', fitsIn( 15 ) ) ).toBe(
			'shop…name.co.uk'
		);
		expect( truncateMiddle( 'my-site.example.com', fitsIn( 13 ) ) ).toBe( 'my…xample.com' );
	} );

	it.each( [
		'shop.example-long-name.co.uk',
		'my-very-long-site-name.wordpress.com',
		'a.b-c.d-e.f-g.h.co.uk',
	] )( 'fits every width without punctuation beside the ellipsis (%s)', ( address ) => {
		for ( let width = 12; width < address.length; width++ ) {
			const result = truncateMiddle( address, fitsIn( width ) );
			expect( result.length ).toBeLessThanOrEqual( width );
			expect( result ).not.toMatch( /[.\-_/:]…|…[.\-_/:]/ );
			expect( result.endsWith( address.slice( -9 ) ) ).toBe( true );
		}
	} );

	it( 'never makes an address with no middle to cut longer', () => {
		expect( truncateMiddle( 'example.co', fitsIn( 5 ) ) ).toBe( 'example.co' );
	} );

	it( 'shows just the ending when nothing else fits', () => {
		expect( truncateMiddle( 'shop.example-long-name.co.uk', fitsIn( 1 ) ) ).toBe( '…name.co.uk' );
	} );
} );
