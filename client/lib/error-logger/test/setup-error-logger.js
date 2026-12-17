/**
 * @vitest-environment jsdom
 */
import { getDiagnosticPath } from '../setup-error-logger';

test( 'connector references stay out of breadcrumbs and error logger paths', () => {
	const ref = 'a'.repeat( 43 );
	const resume = 'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=' + ref;
	expect( getDiagnosticPath( '/log-in/chatgpt/connector?resume=' + ref ) ).toBe(
		'/log-in/chatgpt/connector'
	);
	expect( getDiagnosticPath( '/log-in?redirect_to=' + encodeURIComponent( resume ) ) ).toBe(
		'/log-in'
	);
	expect( getDiagnosticPath( '/log-in?redirect_to=%2Fhome' ) ).toBe(
		'/log-in?redirect_to=%2Fhome'
	);
} );

test( 'keeps settings sanitization and unrelated routes intact', () => {
	expect( getDiagnosticPath( '/me/security/social-login?service=chatgpt&code=fixture' ) ).toBe(
		'/me/security/social-login'
	);
	expect(
		getDiagnosticPath( '/log-in?redirect_to=%2Fme%2Fsecurity%2Fsocial-login%3Fservice%3Dchatgpt' )
	).toBe( '/log-in' );
	expect( getDiagnosticPath( '/log-in/claude/callback?service=claude' ) ).toBe(
		'/log-in/claude/callback?service=claude'
	);
} );
