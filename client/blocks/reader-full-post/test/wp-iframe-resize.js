/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import WPiFrameResize from '../wp-iframe-resize';

const SECRET = 'abc123XYZ0';
const IFRAME_SRC = 'https://embeds.example.net/frame.html#?secret=' + SECRET;

describe( 'WPiFrameResize', () => {
	let wrapper;
	let iframe;
	let stopResize;

	const postMessageFromIframe = ( data, source = iframe.contentWindow ) => {
		window.dispatchEvent( new MessageEvent( 'message', { data, source } ) );
	};

	beforeEach( () => {
		wrapper = document.createElement( 'div' );
		document.body.appendChild( wrapper );

		iframe = document.createElement( 'iframe' );
		iframe.setAttribute( 'data-secret', SECRET );
		iframe.setAttribute( 'src', IFRAME_SRC );
		wrapper.appendChild( iframe );

		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );

		iframe.focus();
		stopResize = WPiFrameResize( wrapper );
	} );

	afterEach( () => {
		stopResize?.();
		stopResize = undefined;
		wrapper.remove();
		vi.restoreAllMocks();
	} );

	it( 'resizes the iframe on a height message', () => {
		postMessageFromIframe( { secret: SECRET, message: 'height', value: 300 } );

		expect( iframe.height ).toBe( '300' );
	} );

	it( 'caps the iframe height at 1000px', () => {
		postMessageFromIframe( { secret: SECRET, message: 'height', value: 5000 } );

		expect( iframe.height ).toBe( '1000' );
	} );

	it( 'navigates the top window to a same-host link', () => {
		postMessageFromIframe( {
			secret: SECRET,
			message: 'link',
			value: 'https://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).toHaveBeenCalledWith( 'https://embeds.example.net/some-post' );
	} );

	it.each( [
		[ 'a javascript: target spoofing the iframe host', 'javascript://embeds.example.net/x' ],
		[ 'a data: target spoofing the iframe host', 'data://embeds.example.net/x' ],
		[ 'a vbscript: target spoofing the iframe host', 'vbscript://embeds.example.net/x' ],
		[ 'a username for the iframe host', 'https://user@embeds.example.net/some-post' ],
		[ 'a password for the iframe host', 'https://:password@embeds.example.net/some-post' ],
		[ 'a different host', 'https://attacker.example/some-post' ],
		[ 'a different port', 'https://embeds.example.net:8443/some-post' ],
		[ 'a blob: target', 'blob:https://embeds.example.net/uuid' ],
		[ 'a relative URL', '/me/account' ],
		[ 'an unparseable URL', 'https://' ],
		[ 'a non-string value', { toString: () => 'https://embeds.example.net/some-post' } ],
	] )( 'does not navigate the top window for a link message with %s', ( _label, value ) => {
		postMessageFromIframe( { secret: SECRET, message: 'link', value } );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'does not navigate the top window for a relative link from a same-origin iframe', () => {
		// A relative target resolved against the top document lands on the Calypso host, which is
		// also this frame's host, so a host comparison alone would wave it through.
		iframe.setAttribute( 'src', 'https://example.com/frame.html#?secret=' + SECRET );

		postMessageFromIframe( { secret: SECRET, message: 'link', value: '/me/account' } );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'navigates the top window to an http link on the iframe host', () => {
		postMessageFromIframe( {
			secret: SECRET,
			message: 'link',
			value: 'http://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).toHaveBeenCalledWith( 'http://embeds.example.net/some-post' );
	} );

	it( 'does not navigate for a link message from an iframe without a src', () => {
		iframe.removeAttribute( 'src' );

		postMessageFromIframe( {
			secret: SECRET,
			message: 'link',
			value: 'https://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'does not navigate for a link message from another window', () => {
		postMessageFromIframe(
			{ secret: SECRET, message: 'link', value: 'https://embeds.example.net/some-post' },
			window
		);

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'does not navigate for a link message carrying the wrong secret', () => {
		postMessageFromIframe( {
			secret: 'wrongsecret',
			message: 'link',
			value: 'https://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'does not navigate for a link message from an unfocused iframe', () => {
		const button = document.createElement( 'button' );
		wrapper.appendChild( button );
		button.focus();

		postMessageFromIframe( {
			secret: SECRET,
			message: 'link',
			value: 'https://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'ignores a secret crafted to break out of the iframe selector', () => {
		postMessageFromIframe( {
			secret: '" ], iframe[ src *= "',
			message: 'link',
			value: 'https://embeds.example.net/some-post',
		} );

		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'stops handling messages once the teardown callback runs', () => {
		stopResize();

		postMessageFromIframe( { secret: SECRET, message: 'height', value: 300 } );

		expect( iframe.height ).toBe( '' );
	} );
} );
