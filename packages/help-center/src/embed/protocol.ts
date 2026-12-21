/**
 * Messages between a site's page that shows the Help Center (the host) and the WordPress.com page
 * that runs it (the app), which the host puts in a frame or opens in its own window.
 */

export const EMBED_MESSAGE_SOURCE = 'wpcom-help-center';

/**
 * ID of the Help Center in its own window, which keeps whether it is open apart from the panel's.
 */
export const EMBED_APP_ID = 'window';

/**
 * Part of the Help Center's header it is dragged by, as a panel and as a frame.
 */
export const DRAG_HANDLE_SELECTOR = '.help-center-header__text';

export type HelpCenterEmbedMode = 'iframe' | 'popup';

/**
 * What the host asks the Help Center to show when it opens. It can't start a chat or write a
 * message: the host runs a site's code, and those are the person's to do.
 */
export type HelpCenterEmbedIntent = {
	/**
	 * Support doc to open.
	 */
	link?: string;
	/**
	 * Post ID of that support doc, when the host knows it.
	 */
	postId?: number;
	/**
	 * Open on the chat with the support assistant, which starts when the person writes to it.
	 */
	chat?: boolean;
};

/**
 * Where on the host the Help Center is used from.
 */
export type HelpCenterEmbedContext = {
	sectionName?: string;
	currentRoute?: string;
	/**
	 * Title of the block selected in the editor, which the guides are picked for.
	 */
	selectedBlock?: string;
};

/**
 * A place in the app's page, in its own pixels.
 */
export type HelpCenterEmbedRect = { left: number; top: number; width: number; height: number };

export type HelpCenterEmbedHostMessage =
	| { type: 'hello'; context?: HelpCenterEmbedContext }
	// The host's context changed, as when the person selects another block.
	| { type: 'context'; context?: HelpCenterEmbedContext }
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
	// What the host shows: `shown` is how a frame opens by itself, as the panel does on a new page.
	| { type: 'state'; shown: boolean; minimized: boolean; unreadCount: number }
	// Where in the frame its header can be dragged by, or nowhere: the host moves the frame.
	| { type: 'handle'; rect?: HelpCenterEmbedRect }
	// What a frame's screen calls the tab, as a chat with a person does, or nothing special.
	| { type: 'title'; title?: string }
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

/**
 * How the app's page is shown: in a frame, or in a window of its own.
 */
export function getEmbedMode(): HelpCenterEmbedMode {
	return window.parent !== window ? 'iframe' : 'popup';
}
