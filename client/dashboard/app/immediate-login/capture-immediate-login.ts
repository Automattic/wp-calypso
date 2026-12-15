// The params wpcom's immediate-login endpoint adds to the landing URL.
const IMMEDIATE_LOGIN_PARAMS = [
	'immediate_login_attempt',
	'immediate_login_success',
	'login_reason',
	'login_email',
	'login_locale',
];

export interface ImmediateLogin {
	isSuccess: boolean;
	email: string;
}

let captured: ImmediateLogin | null = null;

/**
 * Reads the immediate-login params and removes them from the URL. Runs once at boot, before the
 * router starts: a redirect, a 404 or a root error would otherwise drop them or leave them in.
 */
export function captureImmediateLogin(): void {
	const { pathname, search, hash } = window.location;
	const params = new URLSearchParams( search );
	if ( ! params.get( 'immediate_login_attempt' ) ) {
		return;
	}

	// As in classic Calypso, any non-empty value is a success.
	captured = {
		isSuccess: Boolean( params.get( 'immediate_login_success' ) ),
		email: params.get( 'login_email' ) ?? '',
	};

	IMMEDIATE_LOGIN_PARAMS.forEach( ( key ) => params.delete( key ) );
	const query = params.toString();
	window.history.replaceState(
		window.history.state,
		'',
		pathname + ( query ? `?${ query }` : '' ) + hash
	);
}

/** Returns what `captureImmediateLogin()` read, once. */
export function takeImmediateLogin(): ImmediateLogin | null {
	const login = captured;
	captured = null;
	return login;
}
