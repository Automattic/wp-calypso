/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import { createHelpCenterEmbedHost, type HelpCenterEmbedHost } from '../host';
import { EMBED_MESSAGE_SOURCE } from '../protocol';

const APP_ORIGIN = 'https://wordpress.com';
const DOC = 'https://wordpress.com/support/domains/';

function getFrame(): HTMLIFrameElement {
	return document.querySelector( '.help-center-embed iframe' ) as HTMLIFrameElement;
}

/**
 * Delivers a message as the app in the frame would send it.
 */
function receive( data: object, { origin = APP_ORIGIN, source = getFrame().contentWindow } = {} ) {
	window.dispatchEvent(
		new MessageEvent( 'message', {
			origin,
			source,
			data: { source: EMBED_MESSAGE_SOURCE, ...data },
		} )
	);
}

describe( 'the Help Center embed host', () => {
	let host: HelpCenterEmbedHost;
	const open = vi.fn();

	beforeEach( () => {
		open.mockReset();
		vi.stubGlobal( 'open', open );
		window.localStorage.clear();
		window.sessionStorage.clear();
		host = createHelpCenterEmbedHost( { url: `${ APP_ORIGIN }/help`, siteId: 1 } );
	} );

	const opensWindow = () => host.getState().mode === 'popup';

	afterEach( () => {
		host.destroy();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	} );

	it( 'shows the frame, and says what to open once the app has a session', () => {
		host.open( { link: DOC } );

		const frame = getFrame();
		const post = vi.spyOn( frame.contentWindow as Window, 'postMessage' );

		expect( frame.src ).toBe( `${ APP_ORIGIN }/help?iframe&siteId=1` );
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
		const nextPage = createHelpCenterEmbedHost( { url: `${ APP_ORIGIN }/help` } );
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
		expect( new URL( location.assigned ).searchParams.get( 'link' ) ).toBe( DOC );
		expect( new URL( location.assigned ).searchParams.has( 'popup' ) ).toBe( true );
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

	it( 'follows the app when the person minimizes or closes the Help Center', () => {
		host.open();
		receive( { type: 'ready' } );

		receive( { type: 'state', minimized: true, unreadCount: 2 } );
		expect( host.getState() ).toMatchObject( { minimized: true, unreadCount: 2 } );
		// The entry point brings a minimized Help Center back instead of closing it.
		host.toggle();
		expect( host.getState().shown ).toBe( true );

		receive( { type: 'close' } );
		expect( host.getState().shown ).toBe( false );
	} );
} );
