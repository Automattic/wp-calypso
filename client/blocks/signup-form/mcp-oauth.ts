import { useEffect } from 'react';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';

type Attempt = McpOAuthAttempt | null | undefined;
const methods = [ 'google', 'apple', 'github', 'chatgpt', 'claude', 'email' ] as const;

// Keep pending results and the view tied to the same attempt without extending its lifetime.
export function retainMcpSignupAttempt( previous: Attempt, next: McpOAuthAttempt | null ) {
	return previous &&
		next &&
		previous.attempt_id === next.attempt_id &&
		previous.integration === next.integration &&
		previous.expires <= next.expires
		? previous
		: next;
}

export function isMcpExistingAccountNotice( error: unknown ) {
	return (
		!! error &&
		typeof error === 'object' &&
		'error' in error &&
		( error.error === 'user_exists' || error.error === '2FA_enabled' )
	);
}

// A layout change can remount both panels.
const shown = new WeakSet< McpOAuthAttempt >();
export function McpSignupView( { attempt }: { attempt: Attempt } ) {
	useEffect( () => {
		if ( attempt && typeof attempt === 'object' && ! shown.has( attempt ) ) {
			shown.add( attempt );
			recordMcpOAuthStep( attempt, { step: 'signup_visible', result: 'shown' } );
		}
	}, [ attempt ] );
	return null;
}

function signupMethod( service?: string ) {
	return service === 'paypal' ? 'other' : methods.find( ( method ) => method === service );
}

export function recordMcpSignupSelection( attempt: Attempt, service: string ) {
	recordMcpOAuthStep( attempt, {
		step: 'method_selected',
		result: 'selected',
		method: signupMethod( service ),
		entry: 'manual',
	} );
}

export function recordMcpAccountCreation(
	attempt: Attempt,
	service: string | undefined,
	result: 'started' | 'success' | 'failure' | 'switch'
) {
	recordMcpOAuthStep( attempt, {
		step: 'account_create',
		result,
		method: signupMethod( service ),
		entry: service === 'email' ? 'manual' : 'unknown',
		...( result === 'success' && { path: 'new' } ),
		...( result === 'switch' && { path: 'existing' } ),
		...( result === 'failure' && { reason: 'creation_failed' } ),
	} );
}
