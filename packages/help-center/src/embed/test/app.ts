/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import {
	connectHelpCenterEmbedApp,
	isMemberSite,
	isOriginOf,
	watchPageTitle,
	type HelpCenterEmbedApp,
} from '../app';
import { EMBED_MESSAGE_SOURCE } from '../protocol';

const SITE_ORIGIN = 'https://example.com';
const OTHER_ORIGIN = 'https://evil.example';

describe( 'the embedded Help Center app', () => {
	let app: HelpCenterEmbedApp;
	let host: Window;
	let post: ReturnType< typeof vi.spyOn >;
	const onMessage = vi.fn();

	function receive( data: object, origin = SITE_ORIGIN ) {
		window.dispatchEvent(
			new MessageEvent( 'message', {
				origin,
				source: host,
				data: { source: EMBED_MESSAGE_SOURCE, ...data },
			} )
		);
	}

	beforeEach( () => {
		const frame = document.createElement( 'iframe' );
		document.body.append( frame );
		// Any other window stands in for the page that opened this one.
		host = frame.contentWindow as Window;
		window.opener = host;
		post = vi.spyOn( host, 'postMessage' );
		onMessage.mockReset();

		app = connectHelpCenterEmbedApp( {
			mode: 'popup',
			isHostAllowed: ( origin ) => origin === SITE_ORIGIN,
			onMessage,
		} );
	} );

	afterEach( () => {
		app.disconnect();
		window.opener = null;
		document.body.replaceChildren();
	} );

	it( 'asks who the host is without telling it anything', () => {
		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( post ).toHaveBeenCalledWith( { source: EMBED_MESSAGE_SOURCE, type: 'listening' }, '*' );
	} );

	it( 'answers the site it runs for, and passes on what that site says', () => {
		app.setState( { shown: true, minimized: false, unreadCount: 3 } );
		receive( { type: 'hello' } );

		expect( post ).toHaveBeenCalledWith(
			{ source: EMBED_MESSAGE_SOURCE, type: 'ready' },
			SITE_ORIGIN
		);
		expect( post ).toHaveBeenCalledWith(
			expect.objectContaining( { type: 'state', shown: true, unreadCount: 3 } ),
			SITE_ORIGIN
		);

		receive( { type: 'open', intent: { link: 'https://wordpress.com/support/' } } );
		expect( onMessage ).toHaveBeenLastCalledWith( expect.objectContaining( { type: 'open' } ) );
	} );

	it( 'says where it can be dragged by to its host alone, and only when that changes', () => {
		const rect = { left: 52, top: 0, width: 260, height: 56 };
		post.mockClear();

		app.setDragHandle( rect );
		expect( post ).not.toHaveBeenCalled();

		receive( { type: 'hello' } );
		expect( post ).toHaveBeenLastCalledWith(
			{ source: EMBED_MESSAGE_SOURCE, type: 'handle', rect },
			SITE_ORIGIN
		);

		post.mockClear();
		app.setDragHandle( { ...rect } );
		expect( post ).not.toHaveBeenCalled();
	} );

	it( 'tells its host alone what to call the tab, and only when that changes', () => {
		receive( { type: 'hello' } );
		post.mockClear();

		app.setTitle( 'Chat with support' );
		app.setTitle( 'Chat with support' );
		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'title', title: 'Chat with support' } ),
			SITE_ORIGIN
		);

		app.setTitle( undefined );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'title', title: undefined } ),
			SITE_ORIGIN
		);
	} );

	it( "reports the title a screen gives the page, and nothing once the page's own is back", async () => {
		const onChange = vi.fn();
		const nextTick = () => new Promise( ( resolve ) => setTimeout( resolve ) );
		document.title = 'Help Center';
		const stop = watchPageTitle( 'Help Center', onChange );

		document.title = 'Chat with support';
		await nextTick();
		expect( onChange ).toHaveBeenLastCalledWith( 'Chat with support' );

		document.title = 'Help Center';
		await nextTick();
		expect( onChange ).toHaveBeenLastCalledWith( undefined );
		stop();
	} );

	it( 'only tells another host that it will not run, and takes nothing from it', () => {
		post.mockClear();

		receive( { type: 'hello' }, OTHER_ORIGIN );
		receive( { type: 'open' }, OTHER_ORIGIN );

		expect( post ).toHaveBeenCalledTimes( 1 );
		expect( post ).toHaveBeenCalledWith(
			{ source: EMBED_MESSAGE_SOURCE, type: 'unavailable' },
			OTHER_ORIGIN
		);
		expect( onMessage ).not.toHaveBeenCalled();
	} );
} );

describe( 'isMemberSite', () => {
	it.each( [
		[ 'a site the API lists capabilities for', { capabilities: { edit_posts: false } }, true ],
		[ 'a public site described to a visitor', { URL: 'https://example.com' }, false ],
		[ 'a site that did not load', undefined, false ],
	] )( 'checks %s', ( _, site, expected ) => {
		expect( isMemberSite( site ) ).toBe( expected );
	} );
} );

describe( 'isOriginOf', () => {
	it.each( [
		[ 'the site', 'https://example.com', true ],
		[ 'its wp-admin on another domain', 'https://example.wpcomstaging.com', true ],
		[ 'the same host over http', 'http://example.com', false ],
		[ 'a lookalike host', 'https://example.com.evil.example', false ],
	] )( 'checks %s', ( _, origin, expected ) => {
		const urls = [
			'https://example.com/blog',
			'https://example.wpcomstaging.com/wp-admin/',
			undefined,
			'not a url',
		];

		expect( isOriginOf( origin, urls ) ).toBe( expected );
	} );
} );
