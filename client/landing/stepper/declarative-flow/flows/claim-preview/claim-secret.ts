/**
 * A claim link is `/setup/claim-preview?site=<blog_id>#claim=<claim_secret>`. The secret rides in the
 * fragment so no server or referrer sees it. It is moved into the tab's session storage before the
 * login redirect, which would drop the fragment, and taken out of the address.
 */
const STORAGE_PREFIX = 'claim-preview-secret:';

export function getClaimBlogId( search: string = window.location.search ): number | null {
	const blogId = Number( new URLSearchParams( search ).get( 'site' ) );

	return Number.isInteger( blogId ) && blogId > 0 ? blogId : null;
}

function read( blogId: number ): string | null {
	try {
		return window.sessionStorage.getItem( STORAGE_PREFIX + blogId );
	} catch {
		return null;
	}
}

/**
 * Moves the secret from the address into session storage, keyed by the preview, and strips it from
 * the address. Runs on every load of the flow; a load without a secret keeps the stored one.
 */
export function stashClaimSecretFromUrl() {
	const hash = new URLSearchParams( window.location.hash.replace( /^#/, '' ) );
	const secret = hash.get( 'claim' );

	if ( secret === null ) {
		return;
	}

	const blogId = getClaimBlogId();

	if ( blogId && secret ) {
		try {
			window.sessionStorage.setItem( STORAGE_PREFIX + blogId, secret );
		} catch {
			// Without storage the claim works only if the person is already signed in.
		}
	}

	hash.delete( 'claim' );
	const rest = hash.toString();

	window.history.replaceState(
		window.history.state,
		'',
		window.location.pathname + window.location.search + ( rest ? `#${ rest }` : '' )
	);
}

export function getClaimSecret( blogId: number ): string | null {
	return read( blogId ) || null;
}

export function clearClaimSecret( blogId: number ) {
	try {
		window.sessionStorage.removeItem( STORAGE_PREFIX + blogId );
	} catch {
		// Nothing to clear.
	}
}
