const listeners = new Map< number, Set< () => void > >();

/**
 * Asks the site layout's celebration modal to open, for a launch that keeps the user on the
 * page instead of sending them to a URL with `celebrateLaunch`. Call it only once the launch
 * has succeeded: the modal opens straight away, without waiting for the site to refetch.
 *
 * Does nothing when the user has left the site's pages. Check `canCelebrateLaunch()` to
 * confirm the launch another way.
 */
export function requestLaunchCelebration( siteId: number ) {
	listeners.get( siteId )?.forEach( ( listener ) => listener() );
}

/**
 * Whether a celebration modal for the site is on the page.
 */
export function canCelebrateLaunch( siteId: number ) {
	return listeners.has( siteId );
}

export function subscribeToLaunchCelebrations( siteId: number, listener: () => void ) {
	const siteListeners = listeners.get( siteId ) ?? new Set();
	siteListeners.add( listener );
	listeners.set( siteId, siteListeners );

	return () => {
		siteListeners.delete( listener );
		if ( siteListeners.size === 0 && listeners.get( siteId ) === siteListeners ) {
			listeners.delete( siteId );
		}
	};
}
