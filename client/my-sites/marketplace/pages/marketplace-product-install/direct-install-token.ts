const STORAGE_KEY = 'marketplace-direct-install-tokens';
const TOKEN_MAX_AGE_MS = 2 * 60 * 60 * 1000;

type StoredToken = { token: string; createdAt: number };

function generateToken(): string {
	if ( typeof crypto === 'undefined' ) {
		return '';
	}
	if ( typeof crypto.randomUUID === 'function' ) {
		return crypto.randomUUID();
	}
	const bytes = crypto.getRandomValues( new Uint8Array( 16 ) );
	return Array.from( bytes, ( byte ) => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
}

function isStoredToken( entry: unknown ): entry is StoredToken {
	return (
		typeof entry === 'object' &&
		entry !== null &&
		typeof ( entry as StoredToken ).token === 'string' &&
		typeof ( entry as StoredToken ).createdAt === 'number'
	);
}

function parseStoredTokens( raw: string | null ): unknown {
	if ( ! raw ) {
		return null;
	}
	try {
		return JSON.parse( raw );
	} catch {
		return null;
	}
}

// Throws when storage is unavailable; callers decide how to fail.
function readTokens(): StoredToken[] {
	const parsed = parseStoredTokens( window.sessionStorage.getItem( STORAGE_KEY ) );
	if ( ! Array.isArray( parsed ) ) {
		return [];
	}
	const now = Date.now();
	return parsed.filter(
		( entry ): entry is StoredToken =>
			isStoredToken( entry ) && now - entry.createdAt < TOKEN_MAX_AGE_MS
	);
}

function writeTokens( tokens: StoredToken[] ): void {
	if ( tokens.length === 0 ) {
		window.sessionStorage.removeItem( STORAGE_KEY );
		return;
	}
	window.sessionStorage.setItem( STORAGE_KEY, JSON.stringify( tokens ) );
}

/**
 * Creates a single-use token that lets the install page in this tab start an install without a
 * click. Put it in the install URL as `directInstall=<token>`.
 */
export function createDirectInstallToken(): string {
	const token = generateToken();
	if ( ! token ) {
		return token;
	}
	try {
		writeTokens( [ ...readTokens(), { token, createdAt: Date.now() } ] );
	} catch {
		// Without storage the token can never be consumed, so the page handles the visit as if it had
		// no directInstall.
	}
	return token;
}

/**
 * Returns true only if the token was created in this tab and not consumed yet. Leaves it stored.
 */
export function hasDirectInstallToken( token: unknown ): boolean {
	if ( typeof token !== 'string' || token === '' ) {
		return false;
	}
	try {
		return readTokens().some( ( entry ) => entry.token === token );
	} catch {
		return false;
	}
}

/**
 * Returns true only if the token was created in this tab and not consumed yet, and removes it.
 */
export function consumeDirectInstallToken( token: unknown ): boolean {
	if ( typeof token !== 'string' || token === '' ) {
		return false;
	}
	try {
		const tokens = readTokens();
		const remaining = tokens.filter( ( entry ) => entry.token !== token );
		writeTokens( remaining );
		return remaining.length < tokens.length;
	} catch {
		return false;
	}
}
