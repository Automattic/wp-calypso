import {
	createEmbedMessage,
	readEmbedMessage,
	type HelpCenterEmbedAppMessage,
	type HelpCenterEmbedHostMessage,
	type HelpCenterEmbedMode,
	type HelpCenterEmbedRect,
} from './protocol';

/**
 * The app side of the embedded Help Center: the WordPress.com page a site puts in a frame or opens
 * in its own window. That site runs third-party code, so nothing reaches it before its origin is
 * checked, and all it can ask for is to open or close the Help Center.
 */

export type HelpCenterEmbedAppOptions = {
	mode: HelpCenterEmbedMode;
	/**
	 * Whether the origin is the site the person asked for help from.
	 */
	isHostAllowed: ( origin: string ) => boolean;
	onMessage?: ( message: HelpCenterEmbedHostMessage ) => void;
};

export type HelpCenterEmbedAppState = {
	shown: boolean;
	minimized: boolean;
	unreadCount: number;
};

export type HelpCenterEmbedApp = {
	/**
	 * Sends the state the host shows: on its entry point, and for a frame on the frame itself.
	 */
	setState( state: HelpCenterEmbedAppState ): void;
	/**
	 * Tells the host where the header can be dragged by, for it to move a frame. Nowhere hides it.
	 */
	setDragHandle( rect: HelpCenterEmbedRect | undefined ): void;
	/**
	 * Tells the host what to call its tab while a frame's own title is out of sight. Nothing gives
	 * the tab its title back.
	 */
	setTitle( title: string | undefined ): void;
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
	if ( window.parent === window ) {
		return;
	}

	// The message says nothing, so any host may read it.
	window.parent.postMessage( createEmbedMessage( { type: 'loading' } ), '*' );
}

/**
 * Whether the person belongs to the site: the API describes any public site to anyone, and
 * lists the person's capabilities only on a site they are a member of.
 */
export function isMemberSite( site: { capabilities?: object } | null | undefined ): boolean {
	return !! site?.capabilities;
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

/**
 * Calls back with the title a screen gives the page, and with nothing once its own is back.
 */
export function watchPageTitle(
	ownTitle: string,
	onChange: ( title: string | undefined ) => void
): () => void {
	const titles = new MutationObserver( () =>
		onChange( document.title !== ownTitle ? document.title : undefined )
	);

	titles.observe( document.head, { childList: true, subtree: true, characterData: true } );

	return () => titles.disconnect();
}

export function connectHelpCenterEmbedApp(
	options: HelpCenterEmbedAppOptions
): HelpCenterEmbedApp {
	const { mode, isHostAllowed, onMessage } = options;
	let hostOrigin: string | undefined;
	let state: HelpCenterEmbedAppState | undefined;
	let dragHandle: HelpCenterEmbedRect | undefined;
	let title: string | undefined;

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
			if ( ! isHostAllowed( event.origin ) ) {
				// A host the app won't run for learns only that, so it can stop waiting.
				post( { type: 'unavailable' }, event.origin );
				return;
			}

			hostOrigin = event.origin;
			post( { type: 'ready' }, hostOrigin );
			if ( state ) {
				post( { type: 'state', ...state }, hostOrigin );
			}
			if ( dragHandle ) {
				post( { type: 'handle', rect: dragHandle }, hostOrigin );
			}
			if ( title ) {
				post( { type: 'title', title }, hostOrigin );
			}
		}

		if ( hostOrigin && event.origin === hostOrigin ) {
			onMessage?.( message );
		}
	}

	window.addEventListener( 'message', handleMessage );
	listen();

	return {
		setState( nextState ) {
			state = nextState;

			if ( mode === 'popup' ) {
				// The page that opened the window may have moved on, so ask who is there now.
				listen();
			} else {
				post( { type: 'state', ...state }, hostOrigin );
			}
		},
		setDragHandle( rect ) {
			// Measured after every change to the page, so mostly the same as last time.
			if ( JSON.stringify( rect ) !== JSON.stringify( dragHandle ) ) {
				dragHandle = rect;
				post( { type: 'handle', rect }, hostOrigin );
			}
		},
		setTitle( nextTitle ) {
			if ( nextTitle !== title ) {
				title = nextTitle;
				post( { type: 'title', title }, hostOrigin );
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
