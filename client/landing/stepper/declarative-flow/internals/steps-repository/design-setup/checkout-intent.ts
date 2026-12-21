const KEY = 'design-setup-checkout-intent';

// The step picks the design on load only when its `continue` param carries the token this tab
// stored before sending the user to checkout for that design on that site. A link from anyone
// else can't carry the token, so it can't switch the site's theme without a click.
export function createDesignCheckoutIntent( siteId: number, designSlug: string ) {
	const token = window.crypto.randomUUID();
	try {
		window.sessionStorage.setItem( KEY, JSON.stringify( { siteId, designSlug, token } ) );
	} catch {}
	return token;
}

export function consumeDesignCheckoutIntent(
	siteId: number,
	designSlug: string | undefined,
	token: string | null
) {
	try {
		const stored = window.sessionStorage.getItem( KEY );
		const intent = stored ? JSON.parse( stored ) : null;
		const matches =
			intent?.siteId === siteId && intent?.designSlug === designSlug && intent?.token === token;
		// Keep it on a mismatch, so an unrelated visit doesn't spoil a checkout still in progress.
		if ( matches ) {
			window.sessionStorage.removeItem( KEY );
		}
		return matches;
	} catch {
		return false;
	}
}
