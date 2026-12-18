const CLAIMED_KEY = 'checkout-claimed-preview';

/**
 * Tells the thank-you page, which can load after a redirect, which preview site
 * this tab claimed and paid for.
 */
export function rememberClaimedPreview( siteId: number ) {
	try {
		window.sessionStorage.setItem( CLAIMED_KEY, String( siteId ) );
	} catch {}
}

export function forgetClaimedPreview() {
	try {
		window.sessionStorage.removeItem( CLAIMED_KEY );
	} catch {}
}

export function isClaimedPreview( siteId: number ): boolean {
	try {
		return !! siteId && window.sessionStorage.getItem( CLAIMED_KEY ) === String( siteId );
	} catch {
		return false;
	}
}
