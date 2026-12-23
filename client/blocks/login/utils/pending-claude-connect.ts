/**
 * Remembers that Claude should be connected to the account a person is about to log in to.
 *
 * When a Claude sign-in matches no account, the person can say they already have one. The server
 * links a sign-in started while logged out only to an account with the same email, so after they
 * log in they go through Claude once more, this time as that account.
 *
 * The record holds no credential. It stays in this tab (sessionStorage), so a login in another tab
 * never connects Claude by itself.
 */
export const PENDING_CLAUDE_CONNECT_KEY = 'login_pending_claude_connect';

export const PENDING_CLAUDE_CONNECT_TTL_MS = 15 * 60 * 1000;

/** `login`: waiting for the person to log in. `return`: logged in, waiting for Claude to return. */
type Stage = 'login' | 'return';

interface PendingClaudeConnect {
	stage: Stage;
	redirectTo: string | null;
	savedAt: number;
}

function getStorage(): Storage | null {
	try {
		return typeof window !== 'undefined' ? window.sessionStorage : null;
	} catch {
		return null;
	}
}

export function clearPendingClaudeConnect(): void {
	getStorage()?.removeItem( PENDING_CLAUDE_CONNECT_KEY );
}

function save( stage: Stage, redirectTo: string | null = null ): void {
	const record: PendingClaudeConnect = { stage, redirectTo, savedAt: Date.now() };
	getStorage()?.setItem( PENDING_CLAUDE_CONNECT_KEY, JSON.stringify( record ) );
}

function read( stage: Stage, clearInvalid = true ): PendingClaudeConnect | null {
	const raw = getStorage()?.getItem( PENDING_CLAUDE_CONNECT_KEY );
	if ( ! raw ) {
		return null;
	}

	let record: PendingClaudeConnect | null;
	try {
		record = JSON.parse( raw );
	} catch {
		record = null;
	}

	const age = Date.now() - Number( record?.savedAt );
	if ( ! record || ! ( age >= 0 && age < PENDING_CLAUDE_CONNECT_TTL_MS ) ) {
		if ( clearInvalid ) {
			clearPendingClaudeConnect();
		}
		return null;
	}

	return record.stage === stage ? record : null;
}

export function startPendingClaudeConnect(): void {
	save( 'login' );
}

export function isClaudeConnectAwaitingLogin(): boolean {
	return read( 'login' ) !== null;
}

/**
 * @param redirectTo Where the login was headed, as the server returned it.
 */
export function awaitClaudeConnectReturn( redirectTo: string | null ): void {
	save( 'return', redirectTo );
}

export function getClaudeConnectReturn( { clearInvalid = true } = {} ): {
	redirectTo: string | null;
} | null {
	const record = read( 'return', clearInvalid );
	return record && { redirectTo: record.redirectTo };
}
