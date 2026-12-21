import { getBlockType } from '@wordpress/blocks';
import { renderToString } from '@wordpress/element';
import '../editor';

const migrate = ( lines ) =>
	getBlockType( 'a8c/todo' ).deprecated[ 0 ].migrate( {
		items: btoa( encodeURIComponent( lines.join( '\n' ) ) ),
	} );

describe( 'a8c/todo legacy migration', () => {
	it( 'keeps markup in legacy item text as literal text', () => {
		const { list } = migrate( [ 'o <img src=x onerror=alert(1)>' ] );
		const html = renderToString( list );

		expect( html ).not.toContain( '<img' );
		expect( html ).toContain( '&lt;img src=x onerror=alert(1)>' );
	} );

	it( 'migrates plain items with their done state', () => {
		const { list } = migrate( [ 'o Buy milk', 'x Done item' ] );
		const html = renderToString( list );

		expect( list ).toHaveLength( 2 );
		expect( html ).toContain( '<span>o</span><span>Buy milk</span>' );
		expect( html ).toContain( '<span>x</span><span>Done item</span>' );
	} );
} );
