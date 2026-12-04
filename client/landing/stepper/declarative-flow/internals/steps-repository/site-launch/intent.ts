const KEY = 'site-launch-intent';

// The step launches on load only when its URL carries the token this tab stored before checkout,
// which checkout's success return does. It proves this tab started checkout, so a link from anyone
// else can't launch the site; it doesn't verify the payment.
export function createSiteLaunchIntent( siteId: number | string ) {
	const token = window.crypto.randomUUID();
	try {
		window.sessionStorage.setItem( KEY, JSON.stringify( { siteId: String( siteId ), token } ) );
	} catch {}
	return token;
}

export function consumeSiteLaunchIntent( siteId: number | string, token: string | null ) {
	try {
		const stored = window.sessionStorage.getItem( KEY );
		const intent = stored ? JSON.parse( stored ) : null;
		const matches = intent?.siteId === String( siteId ) && intent?.token === token;
		// Keep it on a mismatch, so an unrelated visit doesn't spoil a checkout still in progress.
		if ( matches ) {
			window.sessionStorage.removeItem( KEY );
		}
		return matches;
	} catch {
		return false;
	}
}
