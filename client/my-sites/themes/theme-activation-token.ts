/**
 * The theme page activates a theme on load when its `activating` query arg holds a token
 * issued here for that theme and site, so it can resume activation after checkout or an
 * Atomic transfer. The token is random and kept in this tab's sessionStorage, so a link
 * from anywhere else can't make the page activate a theme.
 */

const STORAGE_KEY = 'theme-activation-tokens';

type TokenMap = Record< string, string >;

const getKey = ( themeId: string, siteId: number ) => `${ siteId }:${ themeId }`;

function readTokens(): TokenMap {
	try {
		const tokens = JSON.parse( window.sessionStorage.getItem( STORAGE_KEY ) ?? '{}' );
		return tokens && typeof tokens === 'object' ? tokens : {};
	} catch {
		return {};
	}
}

function writeTokens( tokens: TokenMap ) {
	try {
		window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( tokens ) );
	} catch {}
}

function createToken() {
	const bytes = new Uint8Array( 16 );
	window.crypto.getRandomValues( bytes );
	return Array.from( bytes, ( byte ) => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
}

/**
 * Returns the token to put in the `activating` query arg of a theme page URL, reusing the
 * one already issued for this theme and site so URLs built on every render stay the same.
 * Returns undefined where it can't be stored, in which case the page won't auto-activate.
 */
export function getThemeActivationToken( themeId: string, siteId: number ): string | undefined {
	if ( typeof window === 'undefined' || ! themeId || ! siteId ) {
		return undefined;
	}

	const key = getKey( themeId, siteId );
	const existing = readTokens()[ key ];
	if ( existing ) {
		return existing;
	}

	let token;
	try {
		token = createToken();
	} catch {
		return undefined;
	}
	writeTokens( { ...readTokens(), [ key ]: token } );
	return readTokens()[ key ] === token ? token : undefined;
}

/**
 * Whether `token` is the one issued for this theme and site. A matching token is used up.
 */
export function consumeThemeActivationToken(
	token: unknown,
	themeId: string,
	siteId: number
): boolean {
	if ( typeof window === 'undefined' || typeof token !== 'string' || ! token ) {
		return false;
	}

	const tokens = readTokens();
	const key = getKey( themeId, siteId );
	if ( tokens[ key ] !== token ) {
		return false;
	}

	delete tokens[ key ];
	writeTokens( tokens );
	return true;
}
