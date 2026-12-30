/** Reads the share code from the current URL and removes it, so it isn't tracked or shared again. */
export function takeShareCode(): string | undefined {
	const url = new URL( window.location.href );
	const code = url.searchParams.get( 'share_code' );
	url.searchParams.delete( 'share_code' );
	window.history.replaceState( window.history.state, '', url.pathname + url.search + url.hash );
	return code && /^[A-Za-z0-9_-]{22}$/.test( code ) ? code : undefined;
}
