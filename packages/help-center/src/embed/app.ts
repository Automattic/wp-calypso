import {
	EMBED_PATH,
	createEmbedMessage,
	getEmbedMode,
	readEmbedMessage,
	type HelpCenterEmbedAppMessage,
	type HelpCenterEmbedHostMessage,
	type HelpCenterEmbedMode,
} from './protocol';

/**
 * The app side of the embedded Help Center: the WordPress.com page a site puts in a frame or opens
 * in its own window. That site runs third-party code, so nothing reaches it before its origin is
 * checked, and all it can ask for is to open or close the Help Center.
 */

export type HelpCenterEmbedAppOptions = {
	mode: HelpCenterEmbedMode;
	/**
	 * Whether the origin is the site the person asked for help from. Returns `undefined` while
	 * that can't be told yet.
	 */
	isHostAllowed: ( origin: string ) => boolean | undefined;
	onMessage?: ( message: HelpCenterEmbedHostMessage ) => void;
};

export type HelpCenterEmbedApp = {
	/**
	 * Asks the host to say hello again, after `isHostAllowed` learned to answer.
	 */
	announce(): void;
	/**
	 * Sends the state the host shows on its entry point.
	 */
	setState( state: { minimized: boolean; unreadCount: number } ): void;
	/**
	 * Tells the host that the person closed the Help Center.
	 */
	close(): void;
	disconnect(): void;
};

function getHostWindow( mode: HelpCenterEmbedMode ): Window | null {
	if ( mode === 'iframe' ) {
		return window.parent !== window ? window.parent : null;
	}

	return window.opener ?? null;
}

/**
 * Tells the page that frames this one that the frame loaded. Called as the app starts, long before
 * it can answer, so the host can tell a slow page from one the browser refused to frame.
 */
export function announceEmbeddedFrame(): void {
	if (
		typeof window === 'undefined' ||
		window.parent === window ||
		window.location.pathname !== EMBED_PATH ||
		getEmbedMode() !== 'iframe'
	) {
		return;
	}

	// The message says nothing, so any host may read it.
	window.parent.postMessage( createEmbedMessage( { type: 'loading' } ), '*' );
}

/**
 * Whether one of the URLs is on the origin.
 */
export function isOriginOf( origin: string, urls: ( string | undefined )[] ): boolean {
	return urls.some( ( url ) => {
		try {
			return !! url && new URL( url ).origin === origin;
		} catch {
			return false;
		}
	} );
}

export function connectHelpCenterEmbedApp(
	options: HelpCenterEmbedAppOptions
): HelpCenterEmbedApp {
	const { mode, isHostAllowed, onMessage } = options;
	let hostOrigin: string | undefined;
	let state: { minimized: boolean; unreadCount: number } | undefined;

	function post( message: HelpCenterEmbedAppMessage, targetOrigin: string | undefined ): void {
		if ( targetOrigin ) {
			getHostWindow( mode )?.postMessage( createEmbedMessage( message ), targetOrigin );
		}
	}

	/**
	 * Asks the host to say hello, which is how the app learns its origin.
	 */
	function listen(): void {
		// The message says nothing, so any host may read it.
		post( { type: 'listening' }, '*' );
	}

	function handleMessage( event: MessageEvent ): void {
		if ( event.source !== getHostWindow( mode ) ) {
			return;
		}

		const message = readEmbedMessage< HelpCenterEmbedHostMessage >( event.data );

		if ( ! message ) {
			return;
		}

		if ( message.type === 'hello' ) {
			const isAllowed = isHostAllowed( event.origin );

			if ( ! isAllowed ) {
				// A host the app won't run for learns only that, so it can stop waiting.
				if ( isAllowed === false ) {
					post( { type: 'unavailable' }, event.origin );
				}
				return;
			}

			hostOrigin = event.origin;
			post( { type: 'ready' }, hostOrigin );
			if ( state ) {
				post( { type: 'state', ...state }, hostOrigin );
			}
		}

		if ( hostOrigin && event.origin === hostOrigin ) {
			onMessage?.( message );
		}
	}

	window.addEventListener( 'message', handleMessage );
	listen();

	return {
		announce: listen,
		setState( nextState ) {
			state = nextState;

			if ( mode === 'popup' ) {
				// The page that opened the window may have moved on, so ask who is there now.
				listen();
			} else {
				post( { type: 'state', ...state }, hostOrigin );
			}
		},
		close() {
			post( { type: 'close' }, hostOrigin );
		},
		disconnect() {
			window.removeEventListener( 'message', handleMessage );
		},
	};
}
