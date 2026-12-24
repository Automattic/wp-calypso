import hashPii from 'calypso/lib/analytics/utils/hash-pii';

const ATTEMPT = 'oauth2_1_funnel_attempt';
const INTEGRATION = 'oauth2_1_funnel_integration';
const EXPIRES = 'oauth2_1_funnel_expires';
const SIGNATURE = 'oauth2_1_funnel_signature';
const MAX_AGE_SECONDS = 15 * 60;
const CLOCK_SKEW_SECONDS = 5 * 60;
const CLOCK_CAPS = 'mcp_oauth_clock_caps';
const HANDOFF = 'mcp_oauth_handoff';
// The methods that leave for a provider. PayPal is recorded as other.
const HANDOFF_METHODS = [ 'chatgpt', 'claude', 'google', 'apple', 'github', 'other' ];
const CHATGPT_FRAGMENT = new RegExp(
	`^#${ ATTEMPT }=([a-f0-9]{32})&${ INTEGRATION }=chatgpt&${ EXPIRES }=([1-9][0-9]{9})$`
);

export type McpOAuthAttempt = {
	attempt_id: string;
	integration: 'chatgpt' | 'claude';
	expires: number;
};

function readAttemptIdentity( { attempt_id, integration }: Partial< McpOAuthAttempt > ) {
	if (
		typeof attempt_id !== 'string' ||
		! /^[a-f0-9]{32}$/.test( attempt_id ) ||
		( integration !== 'claude' && integration !== 'chatgpt' )
	) {
		return null;
	}
	return { attempt_id, integration };
}

function getLocalDeadline( expires: unknown, now = Date.now() ) {
	const seconds = Math.floor( now / 1000 );
	if (
		typeof expires !== 'number' ||
		! Number.isSafeInteger( expires ) ||
		expires <= seconds ||
		expires > seconds + MAX_AGE_SECONDS + CLOCK_SKEW_SECONDS
	) {
		return null;
	}
	// Allow a slow clock at entry, but never give the client more than 15 minutes.
	return Math.min( expires, seconds + MAX_AGE_SECONDS );
}

/** A browser hint only. The reporting join must still match a validated server start. */
export function readMcpOAuthAttempt( value: unknown, now = Date.now() ): McpOAuthAttempt | null {
	if ( ! value || typeof value !== 'object' ) {
		return null;
	}
	const fields = value as Partial< McpOAuthAttempt >;
	const identity = readAttemptIdentity( fields );
	const expires = getLocalDeadline( fields.expires, now );
	return identity && expires !== null ? { ...identity, expires } : null;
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

function parseClockCaps( raw: string | null, now: number ) {
	const caps: Record< number, number > = {};
	let stored: unknown;
	try {
		stored = JSON.parse( raw ?? '{}' );
	} catch {
		return caps;
	}
	if ( ! stored || typeof stored !== 'object' || Array.isArray( stored ) ) {
		return caps;
	}
	for ( const [ key, cap ] of Object.entries( stored ) ) {
		const expiry = Number( key );
		// Keep even a spent local cap until the signed URL itself has expired.
		if (
			/^[1-9]\d{9}$/.test( key ) &&
			expiry > now &&
			expiry <= now + MAX_AGE_SECONDS + CLOCK_SKEW_SECONDS &&
			typeof cap === 'number' &&
			Number.isSafeInteger( cap ) &&
			cap >= expiry - CLOCK_SKEW_SECONDS &&
			cap < expiry
		) {
			caps[ expiry ] = cap;
		}
	}
	return caps;
}

// Reopening a signed URL after signup or a provider round trip must not restart
// a slow clock's 15 minutes. A cap can only shorten a validated hint.
function getClockCap( serverExpiry: number, now: number ) {
	const localExpiry = now + MAX_AGE_SECONDS;
	try {
		const caps = parseClockCaps( window.sessionStorage.getItem( CLOCK_CAPS ), now );
		const previous = caps[ serverExpiry ];
		if ( previous !== undefined && previous <= localExpiry ) {
			return previous;
		}
		if ( localExpiry < serverExpiry ) {
			caps[ serverExpiry ] = localExpiry;
			window.sessionStorage.setItem( CLOCK_CAPS, JSON.stringify( caps ) );
		}
	} catch {
		// With storage blocked, only the local page and the server can enforce the cap.
	}
	return null;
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
	const now = Date.now();
	const attempt = readMcpOAuthAttempt(
		{
			attempt_id: params.get( ATTEMPT ),
			integration: params.get( INTEGRATION ),
			expires,
		},
		now
	);
	if ( ! attempt || typeof window === 'undefined' ) {
		return attempt;
	}
	const cap = getClockCap( expires, Math.floor( now / 1000 ) );
	return cap === null ? attempt : readMcpOAuthAttempt( { ...attempt, expires: cap }, now );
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

function handoffDigest( method: string, { integration, attempt_id, expires }: McpOAuthAttempt ) {
	return hashPii( JSON.stringify( [ method, integration, attempt_id, expires ] ) );
}

// A saved destination can outlive its login. The departure can confirm it, never supply it.
export function saveMcpOAuthHandoff( attempt?: McpOAuthAttempt | null, method?: string ) {
	if ( ! attempt || ! method || ! HANDOFF_METHODS.includes( method ) ) {
		return;
	}
	const identity = readAttemptIdentity( attempt );
	const expires = getLocalDeadline( attempt.expires );
	if ( identity && expires !== null ) {
		const digest = handoffDigest( method, { ...identity, expires } );
		window.sessionStorage.setItem( HANDOFF, JSON.stringify( { digest, expires } ) );
	}
}

export function clearMcpOAuthHandoff() {
	try {
		window.sessionStorage.removeItem( HANDOFF );
	} catch {
		// Best effort. A record left behind still has to match the destination and expires.
	}
}

export function readMcpOAuthHandoff( method: string, destination: McpOAuthAttempt | null ) {
	const now = Date.now();
	const current = readMcpOAuthAttempt( destination, now );
	if ( ! current || ! HANDOFF_METHODS.includes( method ) ) {
		return null;
	}
	try {
		const handoff = JSON.parse( window.sessionStorage.getItem( HANDOFF ) ?? 'null' );
		const deadline = getLocalDeadline( handoff?.expires, now );
		if ( deadline === null ) {
			return null;
		}
		// The digest covers the saved deadline even if the clock has since moved back.
		// Departures from the previous bundle can still be in flight.
		const matches = Object.hasOwn( handoff, 'digest' )
			? handoff.digest === handoffDigest( method, { ...current, expires: handoff.expires } )
			: handoff.method === method &&
				handoff.integration === current.integration &&
				handoff.attempt_id === current.attempt_id;
		return matches ? { ...current, expires: Math.min( deadline, current.expires ) } : null;
	} catch {
		return null;
	}
}

export function getMcpOAuthProperties( attempt?: McpOAuthAttempt | null ) {
	const current = readMcpOAuthAttempt( attempt );
	return current ? { attempt_id: current.attempt_id, integration: current.integration } : null;
}
