const PAYWALL_CONFIRM_SUBSCRIPTION_SOURCES = new Set( [ 'access_paywall', 'paywall_block' ] );

export function isConfirmSubscriptionRedirect( url ) {
	if ( ! url || typeof url !== 'string' ) {
		return false;
	}

	try {
		const urlObject = new URL( url );
		return (
			urlObject.protocol === 'https:' &&
			urlObject.hostname === 'subscribe.wordpress.com' &&
			Boolean( urlObject.searchParams.get( 'activate' )?.trim() )
		);
	} catch {
		return false;
	}
}

export function isPaywallConfirmSubscriptionRedirect( url ) {
	if ( ! isConfirmSubscriptionRedirect( url ) ) {
		return false;
	}

	try {
		const source = new URL( url ).searchParams.get( 'source' )?.trim();
		return Boolean( source && PAYWALL_CONFIRM_SUBSCRIPTION_SOURCES.has( source ) );
	} catch {
		return false;
	}
}

export function canConfirmSubscriptionWithoutLogin( url ) {
	if ( ! isConfirmSubscriptionRedirect( url ) ) {
		return false;
	}

	try {
		const urlObject = new URL( url );
		return (
			urlObject.origin === 'https://subscribe.wordpress.com' &&
			! urlObject.username &&
			! urlObject.password &&
			urlObject.pathname === '/' &&
			Boolean( urlObject.searchParams.get( 'key' )?.trim() ) &&
			Boolean( urlObject.searchParams.get( 'email' )?.trim() ) &&
			! isPaywallConfirmSubscriptionRedirect( url )
		);
	} catch {
		return false;
	}
}

export function isDifferentEmail( currentUserEmail, linkEmail ) {
	const normalize = ( email ) => ( typeof email === 'string' ? email.trim().toLowerCase() : '' );
	const normalizedCurrent = normalize( currentUserEmail );
	const normalizedLink = normalize( linkEmail );

	return Boolean( normalizedCurrent && normalizedLink && normalizedCurrent !== normalizedLink );
}
