import { isHttpUrl } from '../src';

describe( 'isHttpUrl', () => {
	it.each( [
		'https://example.com/a',
		'http://example.com',
		'HTTPS://example.com',
		'//example.com/a',
		'/wp-content/uploads/x.pdf',
	] )( 'accepts %s', ( url ) => {
		expect( isHttpUrl( url ) ).toBe( true );
	} );

	it.each( [
		'javascript:void(0)',
		'JavaScript:void(0)',
		' javascript:void(0)',
		'data:text/html,x',
		'vbscript:x',
		'mailto:a@example.com',
		'',
		null,
		undefined,
	] )( 'rejects %p', ( url ) => {
		expect( isHttpUrl( url ) ).toBe( false );
	} );
} );
