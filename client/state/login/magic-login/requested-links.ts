const STORAGE_KEY = 'magic_login_requested_links';
const TTL_MS = 15 * 60 * 1000;

type Requests = Record< string, number >;

const normalizeEmail = ( email: string ) => email.trim().toLowerCase();

function writeRequests( requests: Requests ) {
	try {
		window.localStorage.setItem( STORAGE_KEY, JSON.stringify( requests ) );
	} catch {
		// Without storage, nothing is remembered and emailed links ask for confirmation.
	}
}

// Expired addresses are also removed from storage, so they don't linger there.
function readUnexpiredRequests(): Requests {
	try {
		const stored: unknown = JSON.parse( window.localStorage.getItem( STORAGE_KEY ) ?? '{}' );
		const entries = Object.entries( stored ?? {} );
		const unexpired = entries.filter(
			( entry ): entry is [ string, number ] =>
				typeof entry[ 1 ] === 'number' && entry[ 1 ] > Date.now()
		);
		const requests = Object.fromEntries( unexpired );

		if ( unexpired.length < entries.length ) {
			writeRequests( requests );
		}

		return requests;
	} catch {
		return {};
	}
}

/**
 * Remembers that this browser was sent a login link it asked for, so opening that link here can
 * log in without asking again.
 *
 * Only call this for a request the user made.
 * @param usernameOrEmail What the user asked to be emailed.
 */
export function rememberRequestedLink( usernameOrEmail: string ) {
	if ( ! usernameOrEmail ) {
		return;
	}

	writeRequests( {
		...readUnexpiredRequests(),
		[ normalizeEmail( usernameOrEmail ) ]: Date.now() + TTL_MS,
	} );
}

/**
 * Whether this browser recently asked for a login email for the address in an emailed link.
 * @param emailAddress The `email` value of the emailed link.
 * @returns True if the link may log in on its own.
 */
export function wasLinkRequested( emailAddress?: string ): boolean {
	// Own properties only, so names such as `constructor` don't match.
	return (
		!! emailAddress && Object.hasOwn( readUnexpiredRequests(), normalizeEmail( emailAddress ) )
	);
}

/**
 * Drops a remembered request once a link has used it, so one request logs in only once
 * without a click.
 * @param emailAddress The `email` value of the emailed link.
 */
export function forgetRequestedLink( emailAddress?: string ) {
	if ( ! emailAddress ) {
		return;
	}

	const requests = readUnexpiredRequests();
	delete requests[ normalizeEmail( emailAddress ) ];
	writeRequests( requests );
}
