const KEY = 'site-launch-intent';

// The step launches on load only on checkout's success return, whose URL carries the token this
// tab stored before checkout. A link alone, or a return from a cancelled checkout, can't.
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
		window.sessionStorage.removeItem( KEY );
		const intent = stored ? JSON.parse( stored ) : null;
		return intent?.siteId === String( siteId ) && intent?.token === token;
	} catch {
		return false;
	}
}
