const STORAGE_KEY = 'wpcom_desktop_login_state';

export function createDesktopLoginState(): string {
	return window.crypto.randomUUID();
}

export function storeDesktopLoginState( state: string ): void {
	try {
		window.sessionStorage.setItem( STORAGE_KEY, state );
	} catch {}
}

/**
 * Checks the `state` returned with the access token against the one stored when this
 * login started, and clears the stored one so it can only be used once.
 */
export function consumeDesktopLoginState( returnedState: string | undefined ): boolean {
	let expectedState: string | null = null;
	try {
		expectedState = window.sessionStorage.getItem( STORAGE_KEY );
		window.sessionStorage.removeItem( STORAGE_KEY );
	} catch {}

	return !! returnedState && !! expectedState && returnedState === expectedState;
}
