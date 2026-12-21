const { resolveWindowOpen } = require( '../../app/window-handlers/external-links/window-open' );

// Electron's default for target="_blank" links and window.open() is a bare standalone window,
// which made links like the dashboard's "WP Admin" look broken (DOTAPP-16). Keep them in the main view.
describe( 'resolveWindowOpen', () => {
	it.each( [
		'https://example.wordpress.com/wp-admin/',
		'https://example.com/wp-admin/',
		'http://example.com/',
	] )( 'loads web URLs in the main view: %o', ( url ) => {
		expect( resolveWindowOpen( url, '' ) ).toEqual( { action: 'deny', urlToLoad: url } );
	} );

	it.each( [
		'file:///etc/hosts',
		'file://attacker-host/share/x.html',
		'javascript:alert(1)',
		'data:text/html,<p>hi</p>',
		'blob:https://wordpress.com/0b5c3f7e-1d2a-4f5b-9c1e-2a3b4c5d6e7f',
		'about:blank#blocked',
		'not a url',
	] )( 'drops other URLs: %o', ( url ) => {
		expect( resolveWindowOpen( url, '' ) ).toEqual( { action: 'deny' } );
	} );

	it.each( [ 'about:blank', '' ] )( 'falls back to the hovered link for %o', ( url ) => {
		const targetURL = 'https://example.com/?p=1&preview=true';
		expect( resolveWindowOpen( url, targetURL ) ).toEqual( {
			action: 'deny',
			urlToLoad: targetURL,
		} );
	} );

	it.each( [
		'file:///etc/hosts',
		'file://attacker-host/share/x.html',
		'file:///C:/Windows/win.ini',
		'javascript:alert(1)',
		'',
	] )( 'drops a blank window when the hovered link is %o', ( targetURL ) => {
		expect( resolveWindowOpen( 'about:blank', targetURL ) ).toEqual( { action: 'deny' } );
	} );

	it( 'does not fall back to the hovered link for a link Chromium blocked', () => {
		expect( resolveWindowOpen( 'about:blank#blocked', 'https://example.wordpress.com/' ) ).toEqual(
			{ action: 'deny' }
		);
	} );

	it( 'allows the Google social login popup', () => {
		const url = 'https://accounts.google.com/o/oauth2/auth?client_id=abc';
		expect( resolveWindowOpen( url, '' ) ).toEqual( { action: 'allow' } );
	} );

	it.each( [
		'https://example.com/?next=https://accounts.google.com/o/oauth2/auth',
		'https://accounts.google.com.example.com/o/oauth2/auth',
		'https://example.com/https://accounts.google.com/o/oauth2/auth',
		'https://accounts.google.com/o/oauth2/authx',
		'https://accounts.google.com/o/oauth2/auth-preview',
	] )( 'loads look-alike Google login URLs in the main view: %o', ( url ) => {
		expect( resolveWindowOpen( url, '' ) ).toEqual( { action: 'deny', urlToLoad: url } );
	} );
} );
