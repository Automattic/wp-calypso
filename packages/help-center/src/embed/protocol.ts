/**
 * Messages between a site's page that shows the Help Center (the host) and the WordPress.com page
 * that runs it (the app), which the host puts in a frame or in its own window.
 */

export const EMBED_MESSAGE_SOURCE = 'wpcom-help-center';

/**
 * Path of the app's page, and the query arguments that say how it is shown.
 */
export const EMBED_PATH = '/help';
export const EMBED_FRAME_ARG = 'iframe';
export const EMBED_WINDOW_ARG = 'popup';

/**
 * App ID of the Help Center on that page, which keeps its saved state apart from the panel's.
 */
export const EMBED_APP_ID = 'window';

export type HelpCenterEmbedMode = 'iframe' | 'popup';

/**
 * What the host asks the Help Center to show when it opens.
 */
export type HelpCenterEmbedIntent = {
	/**
	 * Support doc to open.
	 */
	link?: string;
};

/**
 * Where on the host the Help Center is used from.
 */
export type HelpCenterEmbedContext = {
	sectionName?: string;
	currentRoute?: string;
};

export type HelpCenterEmbedHostMessage =
	| { type: 'hello'; context?: HelpCenterEmbedContext }
	| { type: 'open'; intent?: HelpCenterEmbedIntent }
	| { type: 'close' };

export type HelpCenterEmbedAppMessage =
	// The frame loaded. Sent before the app boots, so the host can tell a slow page from a blocked one.
	| { type: 'loading' }
	// The app listens. The host answers with `hello`, whose origin the app then checks.
	| { type: 'listening' }
	// The app runs for this host.
	| { type: 'ready' }
	// The app won't run for this host: it has no session here, or the host isn't the person's site.
	| { type: 'unavailable' }
	| { type: 'state'; minimized: boolean; unreadCount: number }
	// The person closed the Help Center from inside it.
	| { type: 'close' };

type Message = HelpCenterEmbedHostMessage | HelpCenterEmbedAppMessage;

export function createEmbedMessage< T extends Message >( message: T ) {
	return { ...message, source: EMBED_MESSAGE_SOURCE };
}

/**
 * Returns the message when the data is one of this protocol's, whoever sent it.
 */
export function readEmbedMessage< T extends Message >( data: unknown ): T | undefined {
	if ( ! data || typeof data !== 'object' ) {
		return undefined;
	}

	const { source, type } = data as { source?: unknown; type?: unknown };

	return source === EMBED_MESSAGE_SOURCE && typeof type === 'string' ? ( data as T ) : undefined;
}

export function getEmbedMode(
	search: string = window.location.search
): HelpCenterEmbedMode | undefined {
	const params = new URLSearchParams( search );

	if ( params.has( EMBED_FRAME_ARG ) ) {
		return 'iframe';
	}

	return params.has( EMBED_WINDOW_ARG ) ? 'popup' : undefined;
}
