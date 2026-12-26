const sitesToCelebrate = new Set< number >();
const listeners = new Set< () => void >();

/**
 * Asks the site layout's celebration modal to open, for a launch that keeps the user on the
 * page instead of sending them to a URL with `celebrateLaunch`. Call it only once the launch
 * has succeeded: the modal opens straight away, without waiting for the site to refetch.
 */
export function requestLaunchCelebration( siteId: number ) {
	sitesToCelebrate.add( siteId );
	listeners.forEach( ( listener ) => listener() );
}

/**
 * Whether a launch on this page asked to celebrate the site. Answers true once per request.
 */
export function consumeLaunchCelebration( siteId: number ) {
	return sitesToCelebrate.delete( siteId );
}

export function subscribeToLaunchCelebrations( listener: () => void ) {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
}
