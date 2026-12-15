import {
	createEmbedMessage,
	readEmbedMessage,
	type HelpCenterEmbedAppMessage,
	type HelpCenterEmbedContext,
	type HelpCenterEmbedHostMessage,
	type HelpCenterEmbedIntent,
	type HelpCenterEmbedMode,
	type HelpCenterEmbedRect,
} from './protocol';

/**
 * The host side of the embedded Help Center, with no dependencies so any page can load it.
 *
 * It shows the Help Center in a frame, and in its own window when the browser keeps
 * WordPress.com's cookies from that frame.
 */

const DEFAULT_STRINGS = {
	title: 'Help Center',
	blocked: 'Your browser keeps the Help Center from loading on this page.',
	openWindow: 'Open the Help Center in a new window',
};

export type HelpCenterEmbedHostState = {
	/**
	 * Undefined until the frame has answered.
	 */
	mode: HelpCenterEmbedMode | undefined;
	shown: boolean;
	minimized: boolean;
	unreadCount: number;
};

/**
 * What came of showing the Help Center, for the page to count.
 */
export type HelpCenterEmbedHostEvent = {
	type: 'opened' | 'failed';
	mode: HelpCenterEmbedMode;
	/**
	 * Why it failed: the browser blocked it, the app took too long, or the app can't run here.
	 */
	reason?: 'blocked' | 'timeout' | 'unavailable';
	/**
	 * For a frame that opened, the milliseconds since the page asked for it.
	 */
	duration?: number;
	/**
	 * For a frame that failed, whether the person was looking at it.
	 */
	visible?: boolean;
};

export type HelpCenterEmbedHostOptions = {
	/**
	 * URL of the WordPress.com page that runs the Help Center. Its query arguments are kept.
	 */
	url: string;
	/**
	 * URL of the page that says whether WordPress.com's cookies reach a frame on this page.
	 * Defaults to the one on the same origin as `url`.
	 */
	cookieCheckUrl?: string;
	siteId?: number;
	context?: HelpCenterEmbedContext;
	strings?: Partial< typeof DEFAULT_STRINGS >;
	/**
	 * Load the frame before the first click, so the Help Center can open by itself, as the panel
	 * does on a new page, and report unread messages.
	 */
	preload?: boolean;
	onChange?: ( state: HelpCenterEmbedHostState ) => void;
	onEvent?: ( event: HelpCenterEmbedHostEvent ) => void;
};

export type HelpCenterEmbedHostOpenOptions = {
	/**
	 * No click led here, as when a link to the page opens the Help Center. A browser only opens
	 * a window on a click, so the page offers that click where the frame would be.
	 */
	offerWindow?: boolean;
};

export type HelpCenterEmbedHost = {
	/**
	 * @returns Whether it opened. A browser can block the window.
	 */
	open( intent?: HelpCenterEmbedIntent, options?: HelpCenterEmbedHostOpenOptions ): boolean;
	close(): void;
	toggle(): boolean;
	/**
	 * Tells the Help Center what changed about where the person is on this page.
	 */
	setContext( changes: HelpCenterEmbedContext ): void;
	getState(): HelpCenterEmbedHostState;
	destroy(): void;
};

const WINDOW_NAME = 'wpcom-help-center';
const WINDOW_WIDTH = 420;
const WINDOW_FEATURES = `popup=yes,width=${ WINDOW_WIDTH },height=720`;

const MODE_STORAGE_KEY = 'wpcom-help-center-embed-mode';
const OPEN_STORAGE_KEY = 'wpcom-help-center-embed-open';

// How long a page goes by what it learned before it checks again.
const MODE_TTL = 24 * 60 * 60 * 1000;
const BLOCKED_FRAME_TTL = 60 * 60 * 1000;

const COOKIE_CHECK_PATH = '/widgets/3rd-party-cookie-check/';

// What the Help Center reads from the URL of a page it runs on, so it gets it from this page's.
const PAGE_ARGS: Record< string, string > = { flags: 'wapuu', ref: 'woocommerce-com' };
const COOKIES_ALLOWED = 'WPCOM:3PC:allowed';
const COOKIES_BLOCKED = 'WPCOM:3PC:blocked';

// How long a preload waits for the page to be idle.
const PRELOAD_TIMEOUT = 5 * 1000;

const FRAME_ALIVE_TIMEOUT = 15 * 1000;
// The frame's `load` event and the app's first message can reach the host in either order.
const FRAME_LOAD_GRACE = 3 * 1000;
const APP_READY_TIMEOUT = 45 * 1000;

const STYLE_ID = 'help-center-embed-style';
// Matches the Help Center's own panel: its size, its place and its stacking order.
const STYLE = `
.help-center-embed{position:fixed;z-index:999990;inset-block-end:50px;inset-inline-end:50px;width:410px;height:80vh;max-height:800px;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 4px 8px 0 rgba(0,0,0,.2);transition:height .2s ease-in-out,inset-block-end .2s ease-in-out}
.help-center-embed[hidden]{display:none}
.help-center-embed.is-minimized{height:56px;inset-block-end:0;border-end-start-radius:0;border-end-end-radius:0;transform:none!important}
.help-center-embed__frame{display:block;width:100%;height:100%;border:0}
.help-center-embed__handle{position:absolute;cursor:move;touch-action:none}
.help-center-embed__handle[hidden]{display:none}
.help-center-embed__fallback{box-sizing:border-box;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px;text-align:center;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1e1e1e}
.help-center-embed__fallback p{margin:0}
.help-center-embed__fallback button{padding:8px 16px;border:0;border-radius:2px;background:#3858e9;color:#fff;font:inherit;cursor:pointer}
@media (max-width:480px){.help-center-embed{inset:0;width:auto;height:auto;max-height:none;border-radius:0;transition:none;transform:none!important}.help-center-embed.is-minimized{inset-block-start:auto;height:56px}}
`;

function readStorage( storage: 'localStorage' | 'sessionStorage', key: string ): string | null {
	try {
		return window[ storage ].getItem( key );
	} catch {
		// Storage can throw in a private context.
		return null;
	}
}

function writeStorage(
	storage: 'localStorage' | 'sessionStorage',
	key: string,
	value: string | null
): void {
	try {
		if ( value === null ) {
			window[ storage ].removeItem( key );
		} else {
			window[ storage ].setItem( key, value );
		}
	} catch {
		// Nothing to remember then.
	}
}

/**
 * Whether the window was only just opened, and so shows nothing yet.
 */
function isBlank( popup: Window ): boolean {
	try {
		return popup.location.href === 'about:blank';
	} catch {
		// Another origin's location can't be read: the window already shows the Help Center.
		return false;
	}
}

function readRememberedMode(): HelpCenterEmbedMode | undefined {
	try {
		const { mode, until } = JSON.parse( readStorage( 'localStorage', MODE_STORAGE_KEY ) || '{}' );

		return until > Date.now() && ( mode === 'iframe' || mode === 'popup' ) ? mode : undefined;
	} catch {
		return undefined;
	}
}

function rememberMode( mode: HelpCenterEmbedMode, ttl: number ): void {
	writeStorage(
		'localStorage',
		MODE_STORAGE_KEY,
		JSON.stringify( { mode, until: Date.now() + ttl } )
	);
}

function whenIdle( callback: () => void ): void {
	if ( typeof window.requestIdleCallback === 'function' ) {
		window.requestIdleCallback( callback, { timeout: PRELOAD_TIMEOUT } );
	} else {
		setTimeout( callback, PRELOAD_TIMEOUT );
	}
}

function whenDomReady( callback: () => void ): void {
	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', callback, { once: true } );
	} else {
		callback();
	}
}

export function createHelpCenterEmbedHost(
	options: HelpCenterEmbedHostOptions
): HelpCenterEmbedHost {
	const appUrl = new URL( options.url, window.location.href );
	const appOrigin = appUrl.origin;
	const cookieCheckUrl = options.cookieCheckUrl || new URL( COOKIE_CHECK_PATH, appOrigin ).href;
	const strings = { ...DEFAULT_STRINGS, ...options.strings };
	let context = options.context;
	let container: HTMLDivElement | undefined;
	let frame: HTMLIFrameElement | undefined;
	// Lies over the frame's header, because a drag has to be followed from this page.
	let handle: HTMLDivElement | undefined;
	let isFrameAlive = false;
	let isAppReady = false;
	// Set from the host's own open until the app confirms it: until then its "closed" is old news.
	let isAwaitingOpen = false;
	let pendingIntent: HelpCenterEmbedIntent | undefined;
	// When the page asked for a frame that the app has yet to say it shows.
	let askedAt: number | undefined;
	// How far the person dragged the frame from its corner.
	let offset = { x: 0, y: 0 };
	let aliveTimer: ReturnType< typeof setTimeout > | undefined;
	let readyTimer: ReturnType< typeof setTimeout > | undefined;
	let isDestroyed = false;
	let stopCookieCheck: ( () => void ) | undefined;
	// What had the focus when the page opened the Help Center, which gets it back.
	let opener: HTMLElement | undefined;
	// The tab's own title and the frame's, while the frame's is on the tab.
	let titles: { page: string; frame: string } | undefined;

	let state: HelpCenterEmbedHostState = {
		mode: readRememberedMode(),
		shown: false,
		minimized: false,
		unreadCount: 0,
	};

	function setState( changes: Partial< HelpCenterEmbedHostState > ): void {
		const next = { ...state, ...changes };
		const hasChanged = ( Object.keys( next ) as ( keyof HelpCenterEmbedHostState )[] ).some(
			( key ) => next[ key ] !== state[ key ]
		);

		if ( ! hasChanged ) {
			return;
		}

		const hasClosed = state.shown && ! next.shown;

		state = next;

		if ( container ) {
			container.hidden = ! state.shown;
			container.classList.toggle( 'is-minimized', state.minimized );
		}

		if ( hasClosed ) {
			returnFocus();
		}

		if ( handle && state.minimized ) {
			handle.hidden = true;
		}

		if ( options.preload ) {
			writeStorage( 'sessionStorage', OPEN_STORAGE_KEY, state.shown ? '1' : null );
		}

		options.onChange?.( state );
	}

	/**
	 * Gives the focus back when the Help Center closes with it, as the panel does.
	 */
	function returnFocus(): void {
		const active = document.activeElement;

		if ( opener?.isConnected && ( ! active || active === frame || active === document.body ) ) {
			opener.focus();
		}

		opener = undefined;
	}

	/**
	 * Puts on the tab the title a screen in the frame has, or gives the tab its own back.
	 */
	function setTitle( title: unknown ): void {
		// A title the page gave itself meanwhile is its own, and stays.
		const page = titles?.frame === document.title ? titles.page : document.title;

		if ( typeof title === 'string' && title ) {
			document.title = title.slice( 0, 200 );
			titles = { page, frame: document.title };
		} else if ( titles ) {
			titles = undefined;
			document.title = page;
		}
	}

	function getAppUrl( args: Record< string, string > = {} ): string {
		const url = new URL( appUrl.href );
		const pageArgs = new URLSearchParams( window.location.search );

		if ( options.siteId ) {
			url.searchParams.set( 'siteId', String( options.siteId ) );
		}
		Object.entries( PAGE_ARGS ).forEach( ( [ key, value ] ) => {
			if ( pageArgs.get( key ) === value ) {
				url.searchParams.set( key, value );
			}
		} );
		Object.entries( args ).forEach( ( [ key, value ] ) => url.searchParams.set( key, value ) );

		return url.href;
	}

	function postToApp( target: Window | null | undefined, message: HelpCenterEmbedHostMessage ) {
		target?.postMessage( createEmbedMessage( message ), appOrigin );
	}

	function clearTimers(): void {
		clearTimeout( aliveTimer );
		clearTimeout( readyTimer );
	}

	/**
	 * What the window's URL says to open on, which is all a window that is already open can be told.
	 */
	function getWindowArgs( intent?: HelpCenterEmbedIntent ): Record< string, string > {
		if ( intent?.link ) {
			return { link: intent.link, ...( intent.postId ? { postId: String( intent.postId ) } : {} ) };
		}

		return intent?.chat ? { chat: '1' } : {};
	}

	function openWindow( intent?: HelpCenterEmbedIntent ): boolean {
		const left = Math.max( 0, window.screenX + window.outerWidth - WINDOW_WIDTH - 24 );
		const top = window.screenY + 96;

		// An empty URL returns the window of that name without reloading it, or a blank new one.
		const popup = window.open(
			'',
			WINDOW_NAME,
			`${ WINDOW_FEATURES },left=${ left },top=${ top }`
		);

		if ( ! popup ) {
			options.onEvent?.( { type: 'failed', mode: 'popup', reason: 'blocked' } );
			return false;
		}

		const args = getWindowArgs( intent );

		if ( Object.keys( args ).length || isBlank( popup ) ) {
			popup.location.href = getAppUrl( args );
		}

		popup.focus();
		setState( { shown: false } );
		options.onEvent?.( { type: 'opened', mode: 'popup' } );

		return true;
	}

	/**
	 * Stops trying the frame, and offers the window in its place when the frame is in view.
	 * @param ttl    How long the page keeps to the window.
	 * @param reason Why the frame failed. A frame that cookies don't reach was never tried.
	 */
	function fallBackToWindow( ttl: number, reason?: HelpCenterEmbedHostEvent[ 'reason' ] ): void {
		clearTimers();
		rememberMode( 'popup', ttl );

		if ( reason ) {
			options.onEvent?.( { type: 'failed', mode: 'iframe', reason, visible: state.shown } );
		}
		askedAt = undefined;

		frame?.remove();
		frame = undefined;
		handle = undefined;
		isAppReady = false;
		isAwaitingOpen = false;
		setTitle( undefined );

		if ( container && state.shown ) {
			offerWindow();
		}

		setState( { mode: 'popup', minimized: false } );
	}

	/**
	 * Puts the button that opens the window where the frame would be.
	 */
	function offerWindow(): void {
		const fallback = document.createElement( 'div' );
		const text = document.createElement( 'p' );
		const button = document.createElement( 'button' );

		fallback.className = 'help-center-embed__fallback';
		text.textContent = strings.blocked;
		button.type = 'button';
		button.textContent = strings.openWindow;
		// A new click, which is what lets the browser open the window.
		button.addEventListener( 'click', () => openWindow( pendingIntent ) );
		fallback.append( text, button );
		ensureContainer().replaceChildren( fallback );
		button.focus();
	}

	function ensureContainer(): HTMLDivElement {
		if ( ! document.getElementById( STYLE_ID ) ) {
			const style = document.createElement( 'style' );
			style.id = STYLE_ID;
			style.textContent = STYLE;
			document.head.append( style );
		}

		if ( ! container ) {
			container = document.createElement( 'div' );
			container.className = 'help-center-embed';
			container.hidden = true;
			document.body.append( container );
		}

		return container;
	}

	function ensureFrame(): void {
		if ( frame ) {
			return;
		}

		isFrameAlive = false;
		frame = document.createElement( 'iframe' );
		frame.className = 'help-center-embed__frame';
		frame.title = strings.title;
		// The chat plays a sound when a message comes in, which a frame needs leave for.
		frame.allow = 'clipboard-write; autoplay';
		frame.src = getAppUrl();
		const giveUpOnSilentFrame = () => {
			if ( ! isFrameAlive ) {
				fallBackToWindow( BLOCKED_FRAME_TTL, 'blocked' );
			}
		};
		// The app announces itself before the page finishes loading, so a silent frame was blocked.
		frame.addEventListener( 'load', () => {
			clearTimeout( aliveTimer );
			aliveTimer = setTimeout( giveUpOnSilentFrame, FRAME_LOAD_GRACE );
		} );
		handle = createHandle();
		ensureContainer().replaceChildren( frame, handle );

		clearTimers();
		aliveTimer = setTimeout( giveUpOnSilentFrame, FRAME_ALIVE_TIMEOUT );
		readyTimer = setTimeout( () => {
			if ( ! isAppReady ) {
				fallBackToWindow( 0, 'timeout' );
			}
		}, APP_READY_TIMEOUT );
	}

	/**
	 * Makes the part of this page the person drags the frame by. Out of the way until the app
	 * says where its header's own handle is.
	 */
	function createHandle(): HTMLDivElement {
		const element = document.createElement( 'div' );
		let last: { x: number; y: number } | undefined;

		element.className = 'help-center-embed__handle';
		element.hidden = true;
		element.setAttribute( 'aria-hidden', 'true' );
		element.addEventListener( 'pointerdown', ( event ) => {
			if ( event.button === 0 ) {
				last = { x: event.clientX, y: event.clientY };
				// Keeps the moves coming when the pointer gets ahead of the frame.
				element.setPointerCapture?.( event.pointerId );
				event.preventDefault();
			}
		} );
		element.addEventListener( 'pointermove', ( event ) => {
			if ( last ) {
				moveBy( event.clientX - last.x, event.clientY - last.y );
				last = { x: event.clientX, y: event.clientY };
			}
		} );
		const stop = () => {
			last = undefined;
		};
		element.addEventListener( 'pointerup', stop );
		element.addEventListener( 'pointercancel', stop );

		return element;
	}

	function placeHandle( rect: HelpCenterEmbedRect | undefined ): void {
		if ( ! handle ) {
			return;
		}

		const isUsable =
			!! rect &&
			[ rect.left, rect.top, rect.width, rect.height ].every( Number.isFinite ) &&
			rect.width > 0 &&
			rect.height > 0;

		handle.hidden = ! isUsable || state.minimized;

		if ( rect && isUsable ) {
			Object.assign( handle.style, {
				left: `${ rect.left }px`,
				top: `${ rect.top }px`,
				width: `${ rect.width }px`,
				height: `${ rect.height }px`,
			} );
		}
	}

	/**
	 * Moves the frame as far as the person dragged its header, inside the page's window.
	 */
	function moveBy( x: number, y: number ): void {
		if ( ! container || ! state.shown || state.minimized ) {
			return;
		}

		const rect = container.getBoundingClientRect();
		const { clientWidth, clientHeight } = document.documentElement;

		offset = {
			x: offset.x + Math.min( Math.max( x, -rect.left ), clientWidth - rect.right ),
			y: offset.y + Math.min( Math.max( y, -rect.top ), clientHeight - rect.bottom ),
		};
		container.style.transform = `translate(${ offset.x }px,${ offset.y }px)`;
	}

	/**
	 * Puts the frame back in its corner, as the panel goes back when its window is resized.
	 */
	function resetPosition(): void {
		offset = { x: 0, y: 0 };
		container?.style.removeProperty( 'transform' );
	}

	/**
	 * Counts a frame the page asked for once the app says it shows the Help Center.
	 */
	function reportOpenedFrame(): void {
		if ( askedAt !== undefined ) {
			options.onEvent?.( { type: 'opened', mode: 'iframe', duration: Date.now() - askedAt } );
			askedAt = undefined;
		}
	}

	function sendOpen(): void {
		postToApp( frame?.contentWindow, { type: 'open', intent: pendingIntent } );
		pendingIntent = undefined;
	}

	function handleFrameMessage( message: HelpCenterEmbedAppMessage ): void {
		isFrameAlive = true;

		switch ( message.type ) {
			case 'listening':
				postToApp( frame?.contentWindow, { type: 'hello', context } );
				break;
			case 'unavailable':
				fallBackToWindow( MODE_TTL, 'unavailable' );
				break;
			case 'ready':
				clearTimers();
				isAppReady = true;
				rememberMode( 'iframe', MODE_TTL );
				setState( { mode: 'iframe' } );
				if ( pendingIntent ) {
					sendOpen();
					frame?.focus();
				}
				break;
			case 'state': {
				const shown = !! message.shown;

				if ( shown ) {
					isAwaitingOpen = false;
					reportOpenedFrame();
				}

				setState( {
					// The app opens the frame by itself when the Help Center was left open.
					...( shown || ! isAwaitingOpen ? { shown } : {} ),
					minimized: !! message.minimized,
					unreadCount: Number( message.unreadCount ) || 0,
				} );
				break;
			}
			case 'handle':
				placeHandle( message.rect );
				break;
			case 'title':
				setTitle( message.title );
				break;
			case 'close':
				isAwaitingOpen = false;
				askedAt = undefined;
				setState( { shown: false, minimized: false } );
				break;
		}
	}

	function handleMessage( event: MessageEvent ): void {
		if ( event.origin !== appOrigin ) {
			return;
		}

		const message = readEmbedMessage< HelpCenterEmbedAppMessage >( event.data );

		if ( ! message ) {
			return;
		}

		if ( frame && event.source === frame.contentWindow ) {
			handleFrameMessage( message );
			return;
		}

		// Its own window asks who opened it, then reports what the entry point shows.
		if ( message.type === 'listening' ) {
			postToApp( event.source as Window | null, { type: 'hello', context } );
		} else if ( message.type === 'state' && state.mode === 'popup' ) {
			setState( { unreadCount: Number( message.unreadCount ) || 0 } );
		}
	}

	function open(
		intent?: HelpCenterEmbedIntent,
		{ offerWindow: isWithoutClick }: HelpCenterEmbedHostOpenOptions = {}
	): boolean {
		if ( isDestroyed ) {
			return false;
		}

		if ( state.mode === 'popup' ) {
			if ( ! isWithoutClick ) {
				return openWindow( intent );
			}

			pendingIntent = intent;
			ensureContainer();
			// Shown before the offer, which takes the focus.
			setState( { shown: true } );
			offerWindow();

			return true;
		}

		const active = document.activeElement;

		if ( active instanceof HTMLElement && active !== frame && active !== document.body ) {
			opener = active;
		}

		pendingIntent = intent ?? pendingIntent ?? {};
		ensureFrame();
		isAwaitingOpen = true;
		if ( ! state.shown ) {
			askedAt = Date.now();
		}
		setState( { shown: true } );

		if ( isAppReady ) {
			sendOpen();
			frame?.focus();
		}

		return true;
	}

	function close(): void {
		if ( ! state.shown ) {
			return;
		}

		isAwaitingOpen = false;
		askedAt = undefined;
		setState( { shown: false, minimized: false } );
		postToApp( frame?.contentWindow, { type: 'close' } );
	}

	/**
	 * Closes on Escape from anywhere on the page, as the panel does. The app sees to its own keys.
	 */
	function handleKeydown( event: KeyboardEvent ): void {
		if ( event.key === 'Escape' && state.shown && ! state.minimized ) {
			close();
		}
	}

	function setContext( changes: HelpCenterEmbedContext ): void {
		const next = { ...context, ...changes };

		if ( JSON.stringify( next ) === JSON.stringify( context ) ) {
			return;
		}

		context = next;

		// A frame that isn't ready, and a window, read the context when they ask who the host is.
		if ( isAppReady ) {
			postToApp( frame?.contentWindow, { type: 'context', context } );
		}
	}

	/**
	 * Loads the frame out of sight, so the app can say whether the Help Center was left open.
	 */
	function preload(): void {
		if ( ! options.preload || isDestroyed || state.mode !== 'iframe' ) {
			return;
		}

		// A Help Center that was open on the tab's last page shouldn't wait for the page to be idle.
		if ( readStorage( 'sessionStorage', OPEN_STORAGE_KEY ) ) {
			ensureFrame();
		} else {
			whenIdle( () => {
				if ( ! isDestroyed && state.mode === 'iframe' ) {
					ensureFrame();
				}
			} );
		}
	}

	/**
	 * Asks a small WordPress.com page whether its cookies reach a frame here, so that the first
	 * click already knows whether the frame can work, and can open the window if it can't.
	 */
	function checkCookies(): void {
		const check = document.createElement( 'iframe' );

		function handleAnswer( event: MessageEvent ): void {
			const isAnswer = event.data === COOKIES_ALLOWED || event.data === COOKIES_BLOCKED;

			if ( event.origin !== appOrigin || event.source !== check.contentWindow || ! isAnswer ) {
				return;
			}

			stopCookieCheck?.();

			// What the Help Center's own frame said in the meantime stands.
			if ( state.mode !== undefined ) {
				return;
			}

			if ( event.data === COOKIES_BLOCKED ) {
				fallBackToWindow( MODE_TTL );
			} else {
				rememberMode( 'iframe', MODE_TTL );
				setState( { mode: 'iframe' } );
				preload();
			}
		}

		stopCookieCheck = () => {
			window.removeEventListener( 'message', handleAnswer );
			check.remove();
			stopCookieCheck = undefined;
		};

		check.hidden = true;
		check.title = '';
		check.src = cookieCheckUrl;
		window.addEventListener( 'message', handleAnswer );
		document.body.append( check );
	}

	window.addEventListener( 'message', handleMessage );
	window.addEventListener( 'resize', resetPosition );
	document.addEventListener( 'keydown', handleKeydown );

	if ( state.mode === undefined ) {
		whenDomReady( checkCookies );
	} else {
		whenDomReady( preload );
	}

	return {
		open,
		close,
		toggle() {
			// A minimized Help Center opens back up instead of closing.
			if ( state.mode !== 'popup' && state.shown && ! state.minimized ) {
				close();
				return true;
			}

			return open();
		},
		setContext,
		getState: () => state,
		destroy() {
			isDestroyed = true;
			stopCookieCheck?.();
			clearTimers();
			window.removeEventListener( 'message', handleMessage );
			window.removeEventListener( 'resize', resetPosition );
			document.removeEventListener( 'keydown', handleKeydown );
			setTitle( undefined );
			container?.remove();
			container = undefined;
			frame = undefined;
		},
	};
}
