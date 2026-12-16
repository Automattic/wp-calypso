export function isMcpOAuthRedirect( redirectTo?: string | null ): boolean {
	if ( ! redirectTo ) {
		return false;
	}

	let url: URL;
	try {
		url = new URL( redirectTo );
	} catch {
		try {
			url = new URL( decodeURIComponent( redirectTo ) );
		} catch {
			return false;
		}
	}

	return (
		url.host === 'public-api.wordpress.com' &&
		( url.pathname.startsWith( '/oauth2-1/authorize' ) ||
			url.pathname.startsWith( '/oauth2-1/authenticate' ) )
	);
}
