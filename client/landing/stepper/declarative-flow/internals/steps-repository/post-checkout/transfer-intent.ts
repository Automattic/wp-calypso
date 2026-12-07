const KEY = 'post-checkout-transfer-intent';

// The step starts a transfer on load only when its URL carries the token this tab stored before
// sending the customer to checkout. It proves this tab came through our own checkout, so a link
// from anyone else can't start a transfer; it doesn't verify the payment.
export function createTransferIntent() {
	const token = window.crypto.randomUUID();
	try {
		window.sessionStorage.setItem( KEY, token );
	} catch {}
	return token;
}

export function hasTransferIntent( token: string | null ) {
	try {
		return !! token && window.sessionStorage.getItem( KEY ) === token;
	} catch {
		return false;
	}
}

export function consumeTransferIntent( token: string | null ) {
	if ( hasTransferIntent( token ) ) {
		try {
			window.sessionStorage.removeItem( KEY );
		} catch {}
	}
}
