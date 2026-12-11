import { getEmbedModeFromQuery, getSupportDocLink } from '../utils';

describe( 'getSupportDocLink', () => {
	it.each( [
		'https://wordpress.com/support/domains/',
		'https://wordpress.com/es/support/domains/',
		'https://en.support.wordpress.com/portfolios/',
	] )( 'keeps the support doc %s', ( link ) => {
		expect( getSupportDocLink( link ) ).toBe( link );
	} );

	it.each( [
		[ 'another site', 'https://example.com/support/domains/' ],
		[ 'a lookalike host', 'https://wordpress.com.example.com/support/domains/' ],
		[ 'another WordPress.com page', 'https://wordpress.com/me/security' ],
		[ 'an insecure link', 'http://wordpress.com/support/domains/' ],
		[ 'a script', 'javascript:alert(1)' ],
		[ 'no link', undefined ],
	] )( 'drops %s', ( _, link ) => {
		expect( getSupportDocLink( link ) ).toBeUndefined();
	} );
} );

describe( 'getEmbedModeFromQuery', () => {
	it.each( [
		[ 'a frame', { iframe: '', siteId: '1' }, 'iframe' ],
		[ 'its own window', { popup: '' }, 'popup' ],
		[ 'neither, which is the legacy page', { siteId: '1' }, undefined ],
	] )( 'reads %s', ( _, query, mode ) => {
		expect( getEmbedModeFromQuery( query ) ).toBe( mode );
	} );
} );
