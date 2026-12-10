/**
 * Returns the link if it is a WordPress.com support doc, which is all the window opens from its URL.
 */
export function getSupportDocLink( link?: string ): string | undefined {
	if ( ! link ) {
		return undefined;
	}

	try {
		const { protocol, hostname, pathname, href } = new URL( link );
		const isSupportDoc =
			protocol === 'https:' &&
			( hostname.endsWith( '.support.wordpress.com' ) ||
				( hostname === 'wordpress.com' && /^\/([a-z-]+\/)?support\//.test( pathname ) ) );

		return isSupportDoc ? href : undefined;
	} catch {
		return undefined;
	}
}

const WINDOW_CHANNEL = 'wpcom-help-center-window';

/**
 * Announces this Help Center window to the others, and calls back when a newer one announces itself.
 *
 * A page can only find a window it opened, so one opened from another tab can't be focused: it is replaced.
 * @returns A function that stops listening.
 */
export function claimHelpCenterWindow( onSuperseded: () => void ): () => void {
	if ( typeof BroadcastChannel === 'undefined' ) {
		return () => {};
	}

	const channel = new BroadcastChannel( WINDOW_CHANNEL );
	channel.onmessage = () => onSuperseded();
	channel.postMessage( 'opened' );

	return () => channel.close();
}
