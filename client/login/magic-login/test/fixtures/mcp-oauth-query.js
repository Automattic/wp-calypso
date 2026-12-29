import { captureMcpOAuthLogin } from 'calypso/login/mcp-oauth-context';

export const attemptProperties = { attempt_id: 'a'.repeat( 32 ), integration: 'claude' };

/**
 * The query of a login page that belongs to an MCP attempt, captured as the login routes do it.
 */
export function getMcpOAuthQuery() {
	const redirectTo =
		'https://public-api.wordpress.com/oauth2-1/authorize/?' +
		new URLSearchParams( {
			client_id: 'fixture',
			oauth2_1_funnel_attempt: attemptProperties.attempt_id,
			oauth2_1_funnel_signature: 'f'.repeat( 64 ),
			oauth2_1_funnel_integration: attemptProperties.integration,
			oauth2_1_funnel_expires: String( Math.floor( Date.now() / 1000 ) + 600 ),
		} );
	const query = { redirect_to: redirectTo };
	captureMcpOAuthLogin( {
		querystring: new URLSearchParams( query ).toString(),
		query,
		params: {},
		pathname: '/log-in',
	} );
	return query;
}

/**
 * The steps sent to Tracks, without the properties every step repeats.
 */
export function getRecordedSteps( recordTracksEvent ) {
	return recordTracksEvent.mock.calls
		.filter( ( [ name ] ) => name === 'calypso_mcp_oauth_login_step' )
		.map( ( [ , { attempt_id, integration, site_context_source, ...step } ] ) => {
			expect( site_context_source ).toBe( 'none' );
			expect( { attempt_id, integration } ).toEqual( attemptProperties );
			return step;
		} );
}
