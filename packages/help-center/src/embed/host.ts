import {
	EMBED_FRAME_ARG,
	EMBED_WINDOW_ARG,
	createEmbedMessage,
	readEmbedMessage,
	type HelpCenterEmbedAppMessage,
	type HelpCenterEmbedContext,
	type HelpCenterEmbedHostMessage,
	type HelpCenterEmbedIntent,
	type HelpCenterEmbedMode,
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

export type HelpCenterEmbedHostOptions = {
	/**
	 * URL of the WordPress.com page that runs the Help Center. Its query arguments are kept.
	 */
	url: string;
	siteId?: number;
	context?: HelpCenterEmbedContext;
	strings?: Partial< typeof DEFAULT_STRINGS >;
	/**
	 * Reopen the frame on the tab's next page when it was open on the last one.
	 */
	restoreOpen?: boolean;
	onChange?: ( state: HelpCenterEmbedHostState ) => void;
};

export type HelpCenterEmbedHost = {
	/**
	 * @returns Whether it opened. A browser can block the window.
	 */
	open( intent?: HelpCenterEmbedIntent ): boolean;
	close(): void;
	toggle(): boolean;
	getState(): HelpCenterEmbedHostState;
	destroy(): void;
};

const WINDOW_NAME = 'wpcom-help-center';
const WINDOW_WIDTH = 420;
const WINDOW_FEATURES = `popup=yes,width=${ WINDOW_WIDTH },height=720`;

const MODE_STORAGE_KEY = 'wpcom-help-center-embed-window-until';
const OPEN_STORAGE_KEY = 'wpcom-help-center-embed-open';

// How long a page keeps opening the window before it tries the frame again.
const UNAVAILABLE_TTL = 24 * 60 * 60 * 1000;
const BLOCKED_FRAME_TTL = 60 * 60 * 1000;

const FRAME_ALIVE_TIMEOUT = 15 * 1000;
// The frame's `load` event and the app's first message can reach the host in either order.
const FRAME_LOAD_GRACE = 3 * 1000;
const APP_READY_TIMEOUT = 45 * 1000;

const STYLE_ID = 'help-center-embed-style';
// Matches the Help Center's own panel: its size, its place and its stacking order.
const STYLE = `
.help-center-embed{position:fixed;z-index:999990;inset-block-end:50px;inset-inline-end:50px;width:410px;height:80vh;max-height:800px;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 4px 8px 0 rgba(0,0,0,.2);transition:height .2s ease-in-out,inset-block-end .2s ease-in-out}
.help-center-embed[hidden]{display:none}
.help-center-embed.is-minimized{height:56px;inset-block-end:0;border-end-start-radius:0;border-end-end-radius:0}
.help-center-embed__frame{display:block;width:100%;height:100%;border:0}
.help-center-embed__fallback{box-sizing:border-box;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px;text-align:center;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1e1e1e}
.help-center-embed__fallback p{margin:0}
.help-center-embed__fallback button{padding:8px 16px;border:0;border-radius:2px;background:#3858e9;color:#fff;font:inherit;cursor:pointer}
@media (max-width:480px){.help-center-embed{inset:0;width:auto;height:auto;max-height:none;border-radius:0;transition:none}.help-center-embed.is-minimized{inset-block-start:auto;height:56px}}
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
	const strings = { ...DEFAULT_STRINGS, ...options.strings };
	const context = options.context;
	let container: HTMLDivElement | undefined;
	let frame: HTMLIFrameElement | undefined;
	let isFrameAlive = false;
	let isAppReady = false;
	let pendingIntent: HelpCenterEmbedIntent | undefined;
	let aliveTimer: ReturnType< typeof setTimeout > | undefined;
	let readyTimer: ReturnType< typeof setTimeout > | undefined;
	let isDestroyed = false;

	const opensWindowUntil = Number( readStorage( 'localStorage', MODE_STORAGE_KEY ) ) || 0;

	let state: HelpCenterEmbedHostState = {
		mode: opensWindowUntil > Date.now() ? 'popup' : undefined,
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

		state = next;

		if ( container ) {
			container.hidden = ! state.shown;
			container.classList.toggle( 'is-minimized', state.minimized );
		}

		if ( options.restoreOpen ) {
			writeStorage( 'sessionStorage', OPEN_STORAGE_KEY, state.shown ? '1' : null );
		}

		options.onChange?.( state );
	}

	function getAppUrl( mode: HelpCenterEmbedMode, args: Record< string, string > = {} ): string {
		const url = new URL( appUrl.href );

		url.searchParams.set( mode === 'iframe' ? EMBED_FRAME_ARG : EMBED_WINDOW_ARG, '' );
		if ( options.siteId ) {
			url.searchParams.set( 'siteId', String( options.siteId ) );
		}
		Object.entries( args ).forEach( ( [ key, value ] ) => url.searchParams.set( key, value ) );

		// `?iframe=` reads the same as `?iframe`, which is the form people type.
		return url.href.replace( /([?&])(iframe|popup)=(&|$)/, '$1$2$3' );
	}

	function postToApp( target: Window | null | undefined, message: HelpCenterEmbedHostMessage ) {
		target?.postMessage( createEmbedMessage( message ), appOrigin );
	}

	function clearTimers(): void {
		clearTimeout( aliveTimer );
		clearTimeout( readyTimer );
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
			return false;
		}

		if ( intent?.link || isBlank( popup ) ) {
			popup.location.href = getAppUrl( 'popup', intent?.link ? { link: intent.link } : {} );
		}

		popup.focus();
		setState( { shown: false } );

		return true;
	}

	/**
	 * Stops trying the frame, and offers the window in its place when the frame is in view.
	 */
	function fallBackToWindow( ttl: number ): void {
		clearTimers();
		writeStorage( 'localStorage', MODE_STORAGE_KEY, String( Date.now() + ttl ) );

		frame?.remove();
		frame = undefined;
		isAppReady = false;

		if ( container && state.shown ) {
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
			container.replaceChildren( fallback );
			button.focus();
		}

		setState( { mode: 'popup', minimized: false } );
	}

	function ensureFrame(): void {
		if ( frame ) {
			return;
		}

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

		isFrameAlive = false;
		frame = document.createElement( 'iframe' );
		frame.className = 'help-center-embed__frame';
		frame.title = strings.title;
		frame.allow = 'clipboard-write';
		frame.src = getAppUrl( 'iframe' );
		const giveUpOnSilentFrame = () => {
			if ( ! isFrameAlive ) {
				fallBackToWindow( BLOCKED_FRAME_TTL );
			}
		};
		// The app announces itself before the page finishes loading, so a silent frame was blocked.
		frame.addEventListener( 'load', () => {
			clearTimeout( aliveTimer );
			aliveTimer = setTimeout( giveUpOnSilentFrame, FRAME_LOAD_GRACE );
		} );
		container.replaceChildren( frame );

		clearTimers();
		aliveTimer = setTimeout( giveUpOnSilentFrame, FRAME_ALIVE_TIMEOUT );
		readyTimer = setTimeout( () => {
			if ( ! isAppReady ) {
				fallBackToWindow( 0 );
			}
		}, APP_READY_TIMEOUT );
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
				fallBackToWindow( UNAVAILABLE_TTL );
				break;
			case 'ready':
				clearTimers();
				isAppReady = true;
				writeStorage( 'localStorage', MODE_STORAGE_KEY, null );
				setState( { mode: 'iframe' } );
				if ( state.shown ) {
					sendOpen();
					frame?.focus();
				}
				break;
			case 'state':
				setState( {
					minimized: !! message.minimized,
					unreadCount: Number( message.unreadCount ) || 0,
				} );
				break;
			case 'close':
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

	function open( intent?: HelpCenterEmbedIntent ): boolean {
		if ( isDestroyed ) {
			return false;
		}

		if ( state.mode === 'popup' ) {
			return openWindow( intent );
		}

		pendingIntent = intent ?? pendingIntent ?? {};
		ensureFrame();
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

		setState( { shown: false, minimized: false } );
		postToApp( frame?.contentWindow, { type: 'close' } );
	}

	window.addEventListener( 'message', handleMessage );

	if (
		options.restoreOpen &&
		state.mode !== 'popup' &&
		readStorage( 'sessionStorage', OPEN_STORAGE_KEY )
	) {
		whenDomReady( () => open() );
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
		getState: () => state,
		destroy() {
			isDestroyed = true;
			clearTimers();
			window.removeEventListener( 'message', handleMessage );
			container?.remove();
			container = undefined;
			frame = undefined;
		},
	};
}
