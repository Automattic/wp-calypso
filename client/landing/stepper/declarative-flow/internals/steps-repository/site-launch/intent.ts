const KEY = 'site-launch-intent';

// The step launches on load only when its URL carries the token this tab stored when the user started
// the launch: before checkout, which returns with it on success, or on confirming the pre-launch modal.
// The token doesn't verify a payment.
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
