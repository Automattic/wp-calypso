import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { getMcpOAuthLoginAttempt, getMcpSignupReturn } from 'calypso/login/mcp-oauth-context';
import type { SocialService } from './utils';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';

export function getProviderAttempt(
	query: unknown,
	{
		isLogin,
		mcpOAuthAttempt,
		overrideRedirectUri,
	}: {
		isLogin?: boolean;
		mcpOAuthAttempt?: McpOAuthAttempt | null;
		overrideRedirectUri?: string;
	}
) {
	if ( overrideRedirectUri ) {
		return null;
	}
	return isLogin ? getMcpOAuthLoginAttempt( query ) : mcpOAuthAttempt;
}

// The initial route survives form remounts. Deduplicate observations only.
// Never cache an auth code, change how a button handles it or suppress a retry.
const observed = new WeakSet< object >();

export function observeRedirectReturn(
	query: unknown,
	attempt: McpOAuthAttempt | null | undefined,
	service: SocialService,
	result: 'returned' | 'failure',
	isLogin?: boolean
) {
	if (
		! attempt ||
		( ! isLogin && ! getMcpSignupReturn( attempt, service ) ) ||
		! query ||
		typeof query !== 'object' ||
		observed.has( query )
	) {
		return null;
	}
	observed.add( query );
	recordMcpOAuthStep( attempt, {
		step: 'provider_return',
		result,
		method: service === 'paypal' ? 'other' : service,
	} );
	return attempt;
}
