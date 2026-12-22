/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import {
	createHelpCenterEmbedHost,
	type HelpCenterEmbedHost,
	type HelpCenterEmbedHostEvent,
} from '../host';
import { EMBED_MESSAGE_SOURCE } from '../protocol';

const APP_ORIGIN = 'https://wordpress.com';
const APP_URL = `${ APP_ORIGIN }/widgets/help-center/`;
const DOC = 'https://wordpress.com/support/domains/';

function getFrame(): HTMLIFrameElement {
	return document.querySelector( '.help-center-embed iframe' ) as HTMLIFrameElement;
}

function getCookieCheck(): HTMLIFrameElement {
	return document.querySelector( 'iframe[src*="3rd-party-cookie-check"]' ) as HTMLIFrameElement;
}

function dispatch( data: unknown, origin: string, source: Window | null ) {
	window.dispatchEvent( new MessageEvent( 'message', { origin, source, data } ) );
}

/**
 * Delivers a message as the app in the frame would send it.
 */
function receive( data: object, { origin = APP_ORIGIN, source = getFrame().contentWindow } = {} ) {
	dispatch( { source: EMBED_MESSAGE_SOURCE, ...data }, origin, source );
}

describe( 'the Help Center embed host', () => {
	let host: HelpCenterEmbedHost;
	const open = vi.fn();
	const onEvent = vi.fn();

	const opensWindow = () => host.getState().mode === 'popup';

	/**
	 * Opens the Help Center where cookies don't reach a frame, which is no failure of the frame.
	 */
	const openWindow = ( popup: object | null ) => {
		dispatch( 'WPCOM:3PC:blocked', APP_ORIGIN, getCookieCheck().contentWindow );
		open.mockReturnValue( popup );
		host.open();
	};

	beforeEach( () => {
		open.mockReset();
		onEvent.mockReset();
		vi.stubGlobal( 'open', open );
		window.localStorage.clear();
		window.sessionStorage.clear();
		host = createHelpCenterEmbedHost( { url: APP_URL, siteId: 1, onEvent } );
	} );

	afterEach( () => {
		host.destroy();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	} );

	it( 'shows the frame, and says what to open once the app is ready', () => {
		host.open( { link: DOC } );

		const frame = getFrame();
		const post = vi.spyOn( frame.contentWindow as Window, 'postMessage' );

		expect( frame.src ).toBe( `${ APP_URL }?siteId=1` );
		expect( host.getState() ).toMatchObject( { shown: true, mode: undefined } );

		receive( { type: 'listening' } );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'hello' } ),
			APP_ORIGIN
		);

		receive( { type: 'ready' } );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'open', intent: { link: DOC } } ),
			APP_ORIGIN
		);
		expect( host.getState().mode ).toBe( 'iframe' );
	} );

	it( 'opens its own window from the first click when cookies do not reach a frame', () => {
		const check = getCookieCheck();
		expect( check.src ).toBe( `${ APP_ORIGIN }/widgets/3rd-party-cookie-check/` );

		dispatch( 'WPCOM:3PC:blocked', APP_ORIGIN, check.contentWindow );
		expect( getCookieCheck() ).toBeNull();

		open.mockReturnValue( { location: { href: 'about:blank' }, focus: vi.fn() } );
		expect( host.toggle() ).toBe( true );
		expect( open ).toHaveBeenCalledWith( '', 'wpcom-help-center', expect.any( String ) );
		expect( getFrame() ).toBeNull();
	} );

	it( 'uses the frame when cookies reach it, and does not ask again on the next page', () => {
		dispatch( 'WPCOM:3PC:allowed', APP_ORIGIN, getCookieCheck().contentWindow );
		expect( host.getState().mode ).toBe( 'iframe' );

		const nextPage = createHelpCenterEmbedHost( { url: APP_URL } );
		expect( getCookieCheck() ).toBeNull();
		expect( nextPage.getState().mode ).toBe( 'iframe' );
		nextPage.destroy();
	} );

	it( 'ignores a cookie answer that does not come from the check', () => {
		dispatch( 'WPCOM:3PC:blocked', 'https://example.com', getCookieCheck().contentWindow );
		dispatch( 'WPCOM:3PC:blocked', APP_ORIGIN, window );

		expect( opensWindow() ).toBe( false );
	} );

	it( 'offers its own window when the app cannot run in the frame, and remembers it', () => {
		host.open();
		receive( { type: 'unavailable' } );

		expect( getFrame() ).toBeNull();
		expect( opensWindow() ).toBe( true );

		open.mockReturnValue( { location: { href: 'about:blank' }, focus: vi.fn() } );
		(
			document.querySelector( '.help-center-embed__fallback button' ) as HTMLButtonElement
		 ).click();
		expect( open ).toHaveBeenCalledWith( '', 'wpcom-help-center', expect.any( String ) );
		expect( host.getState().shown ).toBe( false );

		// The next page opens the window from the click itself.
		const nextPage = createHelpCenterEmbedHost( { url: APP_URL } );
		expect( nextPage.getState().mode ).toBe( 'popup' );
		nextPage.destroy();
	} );

	it( 'loads the support doc in its own window, even when that is already open', () => {
		host.open();
		receive( { type: 'unavailable' } );

		const location = {
			assigned: '',
			get href(): string {
				throw new DOMException( 'Blocked a frame from accessing a cross-origin frame.' );
			},
			set href( url: string ) {
				this.assigned = url;
			},
		};
		open.mockReturnValue( { location, focus: vi.fn() } );

		expect( host.open( { link: DOC } ) ).toBe( true );

		const url = new URL( location.assigned );
		expect( url.origin + url.pathname ).toBe( APP_URL );
		expect( url.searchParams.get( 'link' ) ).toBe( DOC );
		expect( url.searchParams.get( 'siteId' ) ).toBe( '1' );
	} );

	it( 'offers its own window when no click led to it, as when a link to the page opens it', () => {
		dispatch( 'WPCOM:3PC:blocked', APP_ORIGIN, getCookieCheck().contentWindow );

		expect( host.open( { chat: true }, { offerWindow: true } ) ).toBe( true );
		expect( open ).not.toHaveBeenCalled();
		expect( host.getState().shown ).toBe( true );

		const location = { href: 'about:blank' };
		open.mockReturnValue( { location, focus: vi.fn() } );
		(
			document.querySelector( '.help-center-embed__fallback button' ) as HTMLButtonElement
		 ).click();

		expect( new URL( location.href ).searchParams.get( 'chat' ) ).toBe( '1' );
		expect( host.getState().shown ).toBe( false );
	} );

	it( 'tells the app where the person is, and again when that changes', () => {
		host.setContext( { selectedBlock: 'Image' } );
		host.open();

		const post = vi.spyOn( getFrame().contentWindow as Window, 'postMessage' );

		receive( { type: 'listening' } );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'hello', context: { selectedBlock: 'Image' } } ),
			APP_ORIGIN
		);

		receive( { type: 'ready' } );
		post.mockClear();

		host.setContext( { selectedBlock: 'Image' } );
		expect( post ).not.toHaveBeenCalled();

		host.setContext( { selectedBlock: '' } );
		expect( post ).toHaveBeenLastCalledWith(
			expect.objectContaining( { type: 'context', context: { selectedBlock: '' } } ),
			APP_ORIGIN
		);
	} );

	it( 'closes on Escape from the page, and gives the focus back to what opened it', () => {
		const button = document.createElement( 'button' );
		document.body.append( button );
		button.focus();

		host.open();
		receive( { type: 'ready' } );
		expect( document.activeElement ).toBe( getFrame() );

		document.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'Escape' } ) );

		expect( host.getState().shown ).toBe( false );
		expect( document.activeElement ).toBe( button );
		button.remove();
	} );

	it( 'puts the title of a screen in the frame on the tab, then gives the tab its own back', () => {
		document.title = 'Dashboard';
		host.open();
		receive( { type: 'ready' } );

		receive( { type: 'title', title: 'Chat with support' } );
		expect( document.title ).toBe( 'Chat with support' );

		receive( { type: 'title' } );
		expect( document.title ).toBe( 'Dashboard' );

		// A title the page gives itself meanwhile is its own, and stays.
		receive( { type: 'title', title: 'Chat with support' } );
		document.title = 'Posts';
		receive( { type: 'title' } );
		expect( document.title ).toBe( 'Posts' );
	} );

	it( "hands the app what it reads from a page's URL, and nothing else", () => {
		window.history.replaceState(
			{},
			'',
			'/?flags=wapuu&ref=woocommerce-com&page=x&help-center=home'
		);
		host.open();
		window.history.replaceState( {}, '', '/' );

		expect( [ ...new URL( getFrame().src ).searchParams.keys() ].sort() ).toEqual( [
			'flags',
			'ref',
			'siteId',
		] );
	} );

	it( 'reports a blocked window, so the entry point can fall back to its link', () => {
		host.open();
		receive( { type: 'unavailable' } );
		open.mockReturnValue( null );

		expect( host.open() ).toBe( false );
	} );

	it( 'gives up on a frame that loads without a word from the app', () => {
		vi.useFakeTimers();
		host.open();
		getFrame().dispatchEvent( new Event( 'load' ) );
		vi.advanceTimersByTime( 3000 );

		expect( opensWindow() ).toBe( true );
		expect( document.querySelector( '.help-center-embed__fallback' ) ).not.toBeNull();
	} );

	it( 'keeps a frame whose app announced itself before it finished loading', () => {
		vi.useFakeTimers();
		host.open();
		receive( { type: 'loading' } );
		getFrame().dispatchEvent( new Event( 'load' ) );
		vi.advanceTimersByTime( 3000 );

		expect( opensWindow() ).toBe( false );
		expect( getFrame() ).not.toBeNull();
	} );

	it( 'ignores messages from another origin or another window', () => {
		host.open();

		receive( { type: 'unavailable' }, { origin: 'https://example.com' } );
		receive( { type: 'unavailable' }, { source: window } );

		expect( opensWindow() ).toBe( false );
		expect( getFrame() ).not.toBeNull();
	} );

	it( 'loads the frame out of sight, and shows it when the app says the Help Center was left open', () => {
		vi.useFakeTimers();
		host.destroy();
		host = createHelpCenterEmbedHost( { url: APP_URL, preload: true, onEvent } );

		// Not before it knows that cookies reach a frame.
		vi.advanceTimersByTime( 5000 );
		expect( getFrame() ).toBeNull();

		dispatch( 'WPCOM:3PC:allowed', APP_ORIGIN, getCookieCheck().contentWindow );
		vi.advanceTimersByTime( 5000 );
		expect( getFrame() ).not.toBeNull();
		expect( host.getState().shown ).toBe( false );

		receive( { type: 'ready' } );
		receive( { type: 'state', shown: true, minimized: false, unreadCount: 1 } );
		expect( host.getState() ).toMatchObject( { shown: true, unreadCount: 1 } );
		// The page didn't ask for it.
		expect( onEvent ).not.toHaveBeenCalled();
	} );

	it( 'keeps a frame the person just opened while the app still says it is closed', () => {
		host.open();
		receive( { type: 'ready' } );

		receive( { type: 'state', shown: false, minimized: false, unreadCount: 0 } );
		expect( host.getState().shown ).toBe( true );

		// Once the app has caught up, its state is followed both ways.
		receive( { type: 'state', shown: true, minimized: false, unreadCount: 0 } );
		receive( { type: 'state', shown: false, minimized: false, unreadCount: 0 } );
		expect( host.getState().shown ).toBe( false );
	} );

	it( 'lets the person drag the frame by the handle the app points out, inside the window', () => {
		host.open();
		receive( { type: 'ready' } );
		const container = document.querySelector( '.help-center-embed' ) as HTMLElement;
		const handle = container.querySelector( '.help-center-embed__handle' ) as HTMLElement;
		const point = ( type: string, clientX = 0, clientY = 0 ) =>
			handle.dispatchEvent( new MouseEvent( type, { clientX, clientY, button: 0 } ) );
		// jsdom refuses to capture a pointer it doesn't know is down.
		handle.setPointerCapture = vi.fn();
		// jsdom lays nothing out: a frame 100px from the left edge of a 1280x1000 window.
		Object.defineProperty( document.documentElement, 'clientWidth', {
			configurable: true,
			value: 1280,
		} );
		Object.defineProperty( document.documentElement, 'clientHeight', {
			configurable: true,
			value: 1000,
		} );
		vi.spyOn( container, 'getBoundingClientRect' ).mockReturnValue( {
			left: 100,
			top: 100,
			right: 510,
			bottom: 900,
		} as DOMRect );

		expect( handle.hidden ).toBe( true );
		receive( { type: 'handle', rect: { left: 52, top: 0, width: 260, height: 56 } } );
		expect( handle.hidden ).toBe( false );
		expect( handle.style.width ).toBe( '260px' );

		point( 'pointerdown', 200, 120 );
		point( 'pointermove', 230, 160 );
		expect( container.style.transform ).toBe( 'translate(30px, 40px)' );

		// No further left than the window's edge.
		point( 'pointermove', -270, 160 );
		expect( container.style.transform ).toBe( 'translate(-70px, 40px)' );

		point( 'pointerup' );
		point( 'pointermove', 500, 500 );
		expect( container.style.transform ).toBe( 'translate(-70px, 40px)' );

		// A minimized Help Center is docked, and its header is a button.
		receive( { type: 'state', shown: true, minimized: true, unreadCount: 0 } );
		expect( handle.hidden ).toBe( true );

		Reflect.deleteProperty( document.documentElement, 'clientWidth' );
		Reflect.deleteProperty( document.documentElement, 'clientHeight' );
	} );

	it( 'follows the app when the person minimizes or closes the Help Center', () => {
		host.open();
		receive( { type: 'ready' } );

		receive( { type: 'state', shown: true, minimized: true, unreadCount: 2 } );
		expect( host.getState() ).toMatchObject( { minimized: true, unreadCount: 2 } );
		// The entry point brings a minimized Help Center back instead of closing it.
		host.toggle();
		expect( host.getState().shown ).toBe( true );

		receive( { type: 'close' } );
		expect( host.getState().shown ).toBe( false );
	} );

	it.each< [ string, () => void, HelpCenterEmbedHostEvent ] >( [
		[
			'a frame it asked for shows the Help Center',
			() => {
				host.open();
				receive( { type: 'ready' } );
				vi.advanceTimersByTime( 1200 );
				receive( { type: 'state', shown: true, minimized: false, unreadCount: 0 } );
				// Asking again while it shows is not another opening.
				host.open( { link: DOC } );
				receive( { type: 'state', shown: true, minimized: false, unreadCount: 1 } );
			},
			{ type: 'opened', mode: 'iframe', duration: 1200 },
		],
		[
			'the window opened',
			() => openWindow( { location: { href: 'about:blank' }, focus: vi.fn() } ),
			{ type: 'opened', mode: 'popup' },
		],
		[
			'the browser blocked the window',
			() => openWindow( null ),
			{ type: 'failed', mode: 'popup', reason: 'blocked' },
		],
		[
			'the frame never answered',
			() => {
				host.open();
				getFrame().dispatchEvent( new Event( 'load' ) );
				vi.advanceTimersByTime( 3000 );
			},
			{ type: 'failed', mode: 'iframe', reason: 'blocked', visible: true },
		],
		[
			'the app was not ready in time',
			() => {
				host.open();
				receive( { type: 'loading' } );
				vi.advanceTimersByTime( 45000 );
			},
			{ type: 'failed', mode: 'iframe', reason: 'timeout', visible: true },
		],
		[
			'the app could not run in a frame the person had closed',
			() => {
				host.open();
				host.close();
				receive( { type: 'unavailable' } );
			},
			{ type: 'failed', mode: 'iframe', reason: 'unavailable', visible: false },
		],
	] )( 'tells the page that %s', ( _, act, event ) => {
		vi.useFakeTimers();
		act();

		expect( onEvent.mock.calls ).toEqual( [ [ event ] ] );
	} );
} );
