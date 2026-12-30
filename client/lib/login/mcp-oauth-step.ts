import { getTrackingPrefs, recordTracksEvent } from '@automattic/calypso-analytics';
import {
	clearMcpOAuthHandoff,
	getMcpOAuthProperties,
	saveMcpOAuthHandoff,
	type McpOAuthAttempt,
} from './mcp-oauth-attempt';

const results = {
	login_visible: [ 'shown' ],
	signup_visible: [ 'shown' ],
	method_selected: [ 'selected' ],
	provider_handoff: [ 'started' ],
	provider_return: [ 'returned', 'failure', 'cancel' ],
	exchange: [ 'success', 'failure' ],
	social_login: [ 'success', 'failure' ],
	email_request: [ 'started', 'success', 'failure' ],
	email_verify: [ 'required', 'started', 'success', 'failure' ],
	password: [ 'required', 'started', 'success', 'failure' ],
	two_factor: [ 'required', 'started', 'success', 'failure' ],
	signup_prompt: [ 'shown' ],
	signup_choice: [ 'selected', 'switch' ],
	account_create: [ 'started', 'success', 'failure', 'switch' ],
	ownership_proof: [ 'required' ],
	link_choice: [ 'shown', 'selected', 'cancel', 'switch' ],
	link: [ 'started', 'success', 'failure' ],
	signed_in: [ 'success' ],
} as const;

const methods = [
	'chatgpt',
	'claude',
	'google',
	'apple',
	'github',
	'email',
	'email_link',
	'email_code',
	'password',
	'passkey',
	'other',
	'unknown',
] as const;
const entries = [ 'auto', 'manual', 'unknown' ] as const;
const paths = [ 'existing', 'new', 'linking', 'unknown' ] as const;
const reasons = [
	'provider_cancel',
	'exchange_failed',
	'verification_failed',
	'creation_failed',
	'link_failed',
	'other',
] as const;

export type McpOAuthMethod = ( typeof methods )[ number ];
export type McpOAuthEntry = ( typeof entries )[ number ];
export type McpOAuthPath = ( typeof paths )[ number ];

type Step = keyof typeof results;
export type McpOAuthStep = {
	[ Key in Step ]: { step: Key; result: ( typeof results )[ Key ][ number ] };
}[ Step ] & {
	method?: McpOAuthMethod;
	entry?: McpOAuthEntry;
	path?: McpOAuthPath;
	reason?: ( typeof reasons )[ number ];
};

function allowed( values: readonly string[], value: unknown ) {
	return typeof value === 'string' && values.includes( value );
}

// Tracks includes the current page and referrer. It keeps the error parameter,
// even in nested redirects. Skip this observation if it could contain free text.
function hasUnexpectedError( url: string ) {
	for ( let depth = 0; depth < 5; depth++ ) {
		if (
			/[?&]error=(?!(?:access_denied|server_error|temporarily_unavailable|invalid_request)?(?:[&#]|$))/i.test(
				url
			)
		) {
			return true;
		}
		const decoded = decodeURIComponent( url );
		if ( decoded === url ) {
			return false;
		}
		url = decoded;
	}
	return true;
}

export function recordMcpOAuthStep(
	attempt: McpOAuthAttempt | null | undefined,
	event: McpOAuthStep
): void {
	try {
		const isHandoff = event.step === 'provider_handoff';
		if ( isHandoff ) {
			clearMcpOAuthHandoff();
		}
		const properties = getMcpOAuthProperties( attempt );
		if ( ! properties || getTrackingPrefs().buckets.analytics !== true ) {
			return;
		}
		if (
			typeof document !== 'undefined' &&
			( hasUnexpectedError( document.location.href ) || hasUnexpectedError( document.referrer ) )
		) {
			return;
		}

		const { step, result, method, entry, path, reason } = event;
		if (
			typeof step !== 'string' ||
			! Object.hasOwn( results, step ) ||
			! allowed( results[ step ], result )
		) {
			return;
		}

		recordTracksEvent( 'calypso_mcp_oauth_login_step', {
			// A connector login does not belong to the last site open in Calypso.
			site_context_source: 'none',
			attempt_id: properties.attempt_id,
			integration: properties.integration,
			step,
			result,
			method: allowed( methods, method ) ? method : 'unknown',
			entry: allowed( entries, entry ) ? entry : 'unknown',
			path: allowed( paths, path ) ? path : 'unknown',
			...( allowed( reasons, reason ) && { reason } ),
		} );
		if ( isHandoff ) {
			saveMcpOAuthHandoff( attempt, method );
		}
	} catch {
		// Tracking and preference reads must never interrupt login or signup.
	}
}
