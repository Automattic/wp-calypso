const KEY = 'site-launch-intent';

// The step launches on load only after the user started the launch in this tab, so a link alone can't.
export function rememberSiteLaunchIntent( siteId: number | string ) {
	try {
		window.sessionStorage.setItem( KEY, String( siteId ) );
	} catch {}
}

export function consumeSiteLaunchIntent( siteId: number | string ) {
	try {
		const stored = window.sessionStorage.getItem( KEY );
		window.sessionStorage.removeItem( KEY );
		return stored === String( siteId );
	} catch {
		return false;
	}
}
