import { isAllowedOrigin } from '../src';

describe( 'isAllowedOrigin', () => {
	test.each( [
		'https://wpcalypso.wordpress.com',
		'https://horizon.wordpress.com',
		'https://container-frisky-fox.calypso.live',
		'http://calypso.localhost:3000',
		'https://calypso.localhost',
	] )( 'accepts %s', ( origin ) => {
		expect( isAllowedOrigin( origin ) ).toBe( true );
	} );

	test.each( [
		'',
		'https://wordpress.com',
		'https://evil.example',
		'//evil.example',
		'javascript:alert(document.domain)//',
		'https://wpcalypso.wordpress.com.evil.example',
		'https://wpcalypso.wordpress.com/path',
		'https://evil.example/https://wpcalypso.wordpress.com',
		'http://container-frisky-fox.calypso.live',
		'https://calypso.localhost.evil.example',
	] )( 'rejects %s', ( origin ) => {
		expect( isAllowedOrigin( origin ) ).toBe( false );
	} );
} );
