const sitesToCelebrate = new Set< number >();

/**
 * Asks the site layout's celebration modal to open once the site shows as launched, for a launch
 * that keeps the user on the page instead of sending them to a URL with `celebrateLaunch`.
 */
export function requestLaunchCelebration( siteId: number ) {
	sitesToCelebrate.add( siteId );
}

/**
 * Whether a launch on this page asked to celebrate the site. Answers true once per request.
 */
export function consumeLaunchCelebration( siteId: number ) {
	return sitesToCelebrate.delete( siteId );
}
