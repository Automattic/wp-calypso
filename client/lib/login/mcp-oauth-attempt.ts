const ATTEMPT = 'oauth2_1_funnel_attempt';
const INTEGRATION = 'oauth2_1_funnel_integration';
const EXPIRES = 'oauth2_1_funnel_expires';
const SIGNATURE = 'oauth2_1_funnel_signature';
const MAX_AGE_SECONDS = 15 * 60;
const CLOCK_SKEW_SECONDS = 5 * 60;
const CLOCK_CAPS = 'mcp_oauth_clock_caps';
const HANDOFF = 'mcp_oauth_handoff';
// The methods that leave for a provider. PayPal is recorded as other.
const HANDOFF_METHODS: unknown[] = [ 'chatgpt', 'claude', 'google', 'apple', 'github', 'other' ];
const CHATGPT_FRAGMENT = new RegExp(
	`^#${ ATTEMPT }=([a-f0-9]{32})&${ INTEGRATION }=chatgpt&${ EXPIRES }=([1-9][0-9]{9})$`
);

export type McpOAuthAttempt = {
	attempt_id: string;
	integration: 'chatgpt' | 'claude';
	expires: number;
};

/** A browser hint only. The reporting join must still match a validated server start. */
export function readMcpOAuthAttempt( value: unknown, now = Date.now() ): McpOAuthAttempt | null {
	if ( ! value || typeof value !== 'object' ) {
		return null;
	}
	const { attempt_id, integration, expires } = value as Partial< McpOAuthAttempt >;
	const seconds = Math.floor( now / 1000 );
	if (
		typeof attempt_id !== 'string' ||
		! /^[a-f0-9]{32}$/.test( attempt_id ) ||
		( integration !== 'claude' && integration !== 'chatgpt' ) ||
		typeof expires !== 'number' ||
		! Number.isSafeInteger( expires ) ||
		expires <= seconds ||
		expires > seconds + MAX_AGE_SECONDS + CLOCK_SKEW_SECONDS
	) {
		return null;
	}
	// Allow a slow clock at entry, but never give the client more than 15 minutes.
	return { attempt_id, integration, expires: Math.min( expires, seconds + MAX_AGE_SECONDS ) };
}

// PHP can treat dots, spaces, array syntax and NULs as aliases for another key.
export function getUnambiguousParams( search: string ): URLSearchParams | null {
	const params = new URLSearchParams( search );
	const names = new Set< string >();
	for ( const name of params.keys() ) {
		if ( ! /^[a-zA-Z0-9_-]+$/.test( name ) || names.has( name ) ) {
			return null;
		}
		names.add( name );
	}
	return params;
}

// Signed URLs may be read again after signup or a provider round trip. A slow
// clock must not restart the local 15 minutes. Store only pairs of timestamps in
// this tab. A cap can shorten a validated hint, never supply or extend one.
function applyClockCap( attempt: McpOAuthAttempt, serverExpiry: number ) {
	if ( typeof window === 'undefined' ) {
		return attempt;
	}
	try {
		const caps: Record< string, number > = JSON.parse(
			window.sessionStorage.getItem( CLOCK_CAPS ) ?? '{}'
		);
		const previous = caps[ serverExpiry ];
		if ( Number.isSafeInteger( previous ) && previous <= attempt.expires ) {
			return readMcpOAuthAttempt( { ...attempt, expires: previous } );
		}
		if ( attempt.expires < serverExpiry ) {
			const now = Math.floor( Date.now() / 1000 );
			for ( const expiry of Object.keys( caps ) ) {
				if (
					! Number.isSafeInteger( caps[ expiry ] ) ||
					! (
						Number( expiry ) > now && Number( expiry ) <= now + MAX_AGE_SECONDS + CLOCK_SKEW_SECONDS
					)
				) {
					delete caps[ expiry ];
				}
			}
			caps[ serverExpiry ] = attempt.expires;
			window.sessionStorage.setItem( CLOCK_CAPS, JSON.stringify( caps ) );
		}
	} catch {
		// With storage blocked, only the local page and the server can enforce the cap.
	}
	return attempt;
}

export function getMcpOAuthAttempt( redirectTo: unknown ): McpOAuthAttempt | null {
	if (
		typeof redirectTo !== 'string' ||
		! /^https:\/\/public-api\.wordpress\.com\/oauth2-1\/(?:authorize|authenticate)\/?\?[^\s#]+$/.test(
			redirectTo
		)
	) {
		return null;
	}

	const params = getUnambiguousParams( redirectTo.slice( redirectTo.indexOf( '?' ) ) );
	if (
		! params ||
		params.has( 'chatgpt_resume' ) ||
		! /^[a-f0-9]{64}$/.test( params.get( SIGNATURE ) ?? '' ) ||
		! /^[1-9]\d{9}$/.test( params.get( EXPIRES ) ?? '' )
	) {
		return null;
	}
	const expires = Number( params.get( EXPIRES ) );
	const attempt = readMcpOAuthAttempt( {
		attempt_id: params.get( ATTEMPT ),
		integration: params.get( INTEGRATION ),
		expires,
	} );
	return attempt && applyClockCap( attempt, expires );
}

export function getChatGPTFragmentAttempt( hash: string ): McpOAuthAttempt | null {
	const match = CHATGPT_FRAGMENT.exec( hash );
	return match
		? readMcpOAuthAttempt( {
				attempt_id: match[ 1 ],
				integration: 'chatgpt',
				expires: Number( match[ 2 ] ),
			} )
		: null;
}

// The attempt that last left this tab for a provider, and which one. The saved login destination can
// outlive its login, so a return needs both. This can confirm a destination, never supply one.
export function saveMcpOAuthHandoff( attempt?: McpOAuthAttempt | null, method?: string ) {
	const current = readMcpOAuthAttempt( attempt );
	if ( current && HANDOFF_METHODS.includes( method ) ) {
		window.sessionStorage.setItem( HANDOFF, JSON.stringify( { ...current, method } ) );
	}
}

export function clearMcpOAuthHandoff() {
	try {
		window.sessionStorage.removeItem( HANDOFF );
	} catch {
		// Best effort. A record left behind still has to match the destination and expires.
	}
}

export function readMcpOAuthHandoff( method: string ): McpOAuthAttempt | null {
	try {
		const handoff = JSON.parse( window.sessionStorage.getItem( HANDOFF ) ?? 'null' );
		return handoff?.method === method ? readMcpOAuthAttempt( handoff ) : null;
	} catch {
		return null;
	}
}

export function getMcpOAuthProperties( attempt?: McpOAuthAttempt | null ) {
	const current = readMcpOAuthAttempt( attempt );
	return current ? { attempt_id: current.attempt_id, integration: current.integration } : null;
}
