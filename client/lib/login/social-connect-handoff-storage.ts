// Signup hands a social account over to the login page when its email already has a
// WordPress.com account. The tokens travel in sessionStorage, which only this tab can
// write, and never in the URL: a link could carry anyone's tokens.
const STORAGE_KEY = 'social_connect_handoff';

export interface SocialConnectHandoff {
	email: string;
	service: string;
	access_token?: string;
	id_token?: string | null;
}

export function storeSocialConnectHandoff( handoff: SocialConnectHandoff ): void {
	try {
		window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( handoff ) );
	} catch {}
}

/**
 * Returns the stored handoff and removes it, so it can only be used once.
 */
export function takeSocialConnectHandoff(): SocialConnectHandoff | null {
	try {
		const stored = window.sessionStorage.getItem( STORAGE_KEY );
		window.sessionStorage.removeItem( STORAGE_KEY );

		const { email, service, access_token, id_token } = JSON.parse( stored ?? 'null' ) ?? {};
		if ( ! email || ! service || ! ( access_token || id_token ) ) {
			return null;
		}
		return { email, service, access_token, id_token };
	} catch {
		return null;
	}
}
