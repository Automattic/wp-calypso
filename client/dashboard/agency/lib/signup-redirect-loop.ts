const SIGNUP_REDIRECT_KEY = 'a4a_signup_redirect_at';

// Long enough for a round trip through the signup page, which takes two full page loads.
const SIGNUP_REDIRECT_LOOP_WINDOW_MS = 60 * 1000;

/**
 * Thrown instead of a second trip to signup: signup sends users with an agency back here, so
 * the signup site is signed in to another account.
 */
export class AgencyAccountMismatchError extends Error {
	constructor() {
		super( 'Signup sent the user back to a dashboard whose account has no agency.' );
		this.name = 'AgencyAccountMismatchError';
	}
}

/**
 * Records a trip to signup. Returns false when the last one was moments ago, since another
 * trip would loop.
 */
export function startSignupRedirect(): boolean {
	try {
		const now = Date.now();
		const last = Number( window.sessionStorage.getItem( SIGNUP_REDIRECT_KEY ) );
		if ( last && now >= last && now - last < SIGNUP_REDIRECT_LOOP_WINDOW_MS ) {
			return false;
		}
		window.sessionStorage.setItem( SIGNUP_REDIRECT_KEY, String( now ) );
	} catch {
		// Without sessionStorage the loop can't be detected, so keep the redirect.
	}
	return true;
}

export function clearSignupRedirect() {
	try {
		window.sessionStorage.removeItem( SIGNUP_REDIRECT_KEY );
	} catch {}
}
