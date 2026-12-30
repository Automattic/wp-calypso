import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { ATOMIC_TRANSFER_WAIT_MS, RestAPIClient } from './rest-api-client';
import type { AccountClosureResponse, AccountDetails } from './types';

const MAX_ERROR_LENGTH = 300;

// An account with an active Atomic site cannot be closed. Cancelling the plan
// (done by the spec) deprovisions the site asynchronously, so the close keeps
// returning `atomic-site` until that completes (~80s in CI). Retry over this
// window before treating the failure as a leak; the margin absorbs variance.
const ATOMIC_DEPROVISION_TIMEOUT_MS = 180 * 1000;
const ATOMIC_DEPROVISION_POLL_MS = 15 * 1000;

// Fresh signup tokens can reach `/me` before the account-close endpoint.
const TOKEN_PROPAGATION_TIMEOUT_MS = 30 * 1000;
const TOKEN_PROPAGATION_POLL_MS = 5 * 1000;

// The reap runs in `globalTeardown`, which no Playwright timeout bounds, and
// `sendRequest` issues bare `fetch` calls that can stall far longer than a poll
// interval. Cap the whole thing so it cannot consume the build's remaining time
// and starve the leak-check step that reports the outcome. It covers the re-cancel's
// transfer wait too, so a reap that uses both waits can still write its marker.
const REAP_TOTAL_TIMEOUT_MS = ATOMIC_TRANSFER_WAIT_MS + ATOMIC_DEPROVISION_TIMEOUT_MS + 60 * 1000;

export interface PendingClose {
	userID: number;
	username: string;
	email: string;
	/**
	 * Needed to close the account later. Signup accounts are passwordless, so the
	 * token is the only lever and cannot be re-derived from the credentials.
	 * Keep pending records off `test/e2e/output`, which CI publishes as artifacts.
	 */
	bearerToken: string;
}

export interface AccountLeak {
	/**
	 * Numeric user ID; absent when a signup response created an account but did
	 * not return its ID. Markers then fall back to keying on the email.
	 */
	userID?: number;
	username: string;
	email: string;
	/** Optional blog URLs the caller tracked, surfaced in the marker for richer evidence. */
	blogs?: string[];
	/** The error that caused the leak; reduced to its message in the marker. */
	error?: unknown;
	/** Set when cancelling the Atomic plan failed, so the site is not being removed. */
	cancelError?: unknown;
}

/**
 * Absolute path of the marker file for a given account inside `leakDir`. Keyed
 * by user ID when known, otherwise by a filesystem-safe form of the email so an
 * account created without a returned ID is still recorded.
 *
 * @param {string} leakDir Directory where markers are written.
 * @param {number|string} key The user ID, or an email/identifier fallback.
 * @returns {string} Absolute marker file path.
 */
function markerPath( leakDir: string, key: number | string ): string {
	// `encodeURIComponent` is injective, so distinct emails never collide on the
	// same marker file (a plain character-class replacement would collapse e.g.
	// `+` and `@` to `_` and let two accounts overwrite each other).
	const safeKey = typeof key === 'number' ? String( key ) : encodeURIComponent( key );
	return path.join( leakDir, `account-${ safeKey }.json` );
}

/**
 * Reduces an unknown error to a short, single-line message safe to embed in a
 * marker. Plain objects (e.g. a `{ success: false, … }` close response) are
 * JSON-serialized so the CI artifact says why the close failed rather than the
 * useless `"[object Object]"` that `String()` would produce.
 *
 * @param {unknown} error The error value.
 * @returns {string} A bounded message string.
 */
function errorMessage( error: unknown ): string {
	let message: string;
	if ( error instanceof Error ) {
		message = error.message;
	} else if ( error && typeof error === 'object' ) {
		// `JSON.stringify` returns `undefined` (not `"undefined"`) when the value
		// serializes to nothing, e.g. a custom `toJSON()` returning undefined; fall
		// back to `String()` so `.slice` below never throws.
		let serialized: string | undefined;
		try {
			serialized = JSON.stringify( error );
		} catch {
			serialized = undefined;
		}
		message = serialized !== undefined ? serialized : String( error );
	} else {
		message = String( error ?? '' );
	}
	return message.slice( 0, MAX_ERROR_LENGTH );
}

/**
 * Whether a failed account close was rejected because the account still owns an
 * active Atomic site (WordPress.com error code `atomic-site`). `closeAccount`
 * returns the raw API response, so the code arrives as `{ error: 'atomic-site' }`;
 * the serialized-message fallback covers a thrown error carrying the same code.
 *
 * @param {unknown} error The close error or response value.
 * @returns {boolean} True when the close was blocked by an active Atomic site.
 */
function isActiveAtomicSiteError( error: unknown ): boolean {
	if (
		error &&
		typeof error === 'object' &&
		( error as { error?: unknown } ).error === 'atomic-site'
	) {
		return true;
	}
	return /atomic-site|active atomic sites/i.test( errorMessage( error ) );
}

/**
 * Matches only raw close responses. A thrown `invalid_token` came from the
 * preliminary `/me` request; see `isTransientInvalidTokenCloseError`.
 */
function isTransientInvalidTokenCloseResponse( error: unknown ): boolean {
	return (
		!! error &&
		typeof error === 'object' &&
		! ( error instanceof Error ) &&
		( error as { error?: unknown } ).error === 'invalid_token'
	);
}

/**
 * Whether a thrown `invalid_token` from the close's `/me` precheck was transient.
 * A fresh signup token can be rejected by one request and accepted by the next,
 * so it only means the account is gone if `/me` keeps rejecting it.
 *
 * @param {RestAPIClient} client REST API client authenticated as the account.
 * @param {unknown} error The close error.
 * @param {boolean} wasAccepted Whether the token was already accepted since the first rejection.
 * @returns {Promise<boolean>} True when the token was, or now is, accepted.
 */
async function isTransientInvalidTokenCloseError(
	client: RestAPIClient,
	error: unknown,
	wasAccepted: boolean
): Promise< boolean > {
	if ( ! ( error instanceof Error ) || ! /invalid_token/.test( error.message ) ) {
		return false;
	}
	if ( wasAccepted ) {
		return true;
	}
	try {
		await client.getMyAccountInformation();
		return true;
	} catch {
		return false;
	}
}

/**
 * Whether an error from a `/me` request indicates the account is gone (a dead or
 * invalid bearer token), as opposed to a transient/network/server error.
 *
 * Used to decide, after a failed account close, whether a surviving leak marker
 * should be cleared (account already closed) or kept (state unknown -> assume leak).
 * Errors thrown by `RestAPIClient.getMyAccountInformation` are `Error`s whose
 * message is `"<code>: <message>"` (e.g. `"invalid_token: …"`).
 *
 * Assumption: an auth error here means the account was closed. This is not
 * provable in general - a revoked or expired token on a still-open account would
 * be misclassified as closed, clearing a real leak. It holds in practice because
 * the accounts torn down here are created within the same test and live for
 * minutes: the bearer token is long-lived relative to that window, so a token
 * going dead mid-test for any reason other than the account being closed (e.g.
 * the in-body UI close, which is exactly the no-leak case) is unlikely.
 *
 * @param {unknown} error The error value.
 * @returns {boolean} True only for a confirmed dead-token / unauthorized error.
 */
export function isAccountClosedError( error: unknown ): boolean {
	const message = error instanceof Error ? error.message : String( error ?? '' );
	// `invalid_username` is included because it means the account never existed
	// (a rejected/throttled signup, surfaced via the bearer-token login fallback),
	// so like the auth codes above it is a "nothing to leak" signal, not a bug.
	return /invalid_token|authorization_required|unauthorized|user_not_found|invalid_username/i.test(
		message
	);
}

/**
 * Records a teardown leak for an account that could not be closed.
 *
 * Writes one whole file per user under `leakDir`. Distinct user IDs map to
 * distinct files, so concurrent Playwright workers never contend. Never throws.
 *
 * @param {string} leakDir Directory where markers are written.
 * @param {AccountLeak} leak Details of the leaked account.
 * @returns {boolean} Whether the marker reached disk. Callers that are about to
 * discard their own copy of the evidence must check it.
 */
export function recordAccountLeak( leakDir: string, leak: AccountLeak ): boolean {
	const key = leak.userID || leak.email;
	try {
		mkdirSync( leakDir, { recursive: true } );
		const payload = {
			...( leak.userID ? { userID: leak.userID } : {} ),
			username: leak.username,
			email: leak.email,
			...( leak.blogs && leak.blogs.length ? { blogs: leak.blogs } : {} ),
			error: errorMessage( leak.error ),
			...( leak.cancelError ? { cancelError: errorMessage( leak.cancelError ) } : {} ),
		};
		writeFileSync( markerPath( leakDir, key ), JSON.stringify( payload ) + '\n' );
		return true;
	} catch ( error ) {
		console.warn( `Failed to record teardown leak marker for account ${ key }: ${ error }` );
		return false;
	}
}

/**
 * Clears the teardown leak marker for an account that was successfully closed
 * (or confirmed already gone). Idempotent and never throws.
 *
 * @param {string} leakDir Directory where markers are written.
 * @param {number} userID The user ID.
 */
export function clearAccountLeak( leakDir: string, userID: number ): void {
	try {
		rmSync( markerPath( leakDir, userID ), { force: true } );
	} catch ( error ) {
		console.warn( `Failed to clear teardown leak marker for user ${ userID }: ${ error }` );
	}
}

/**
 * Absolute path of the pending-close record for an account inside `pendingDir`.
 *
 * @param {string} pendingDir Directory where pending records are written.
 * @param {number} userID The user ID.
 * @returns {string} Absolute record file path.
 */
function pendingPath( pendingDir: string, userID: number ): string {
	return path.join( pendingDir, `pending-${ userID }.json` );
}

/**
 * Defers an account close that is blocked by an Atomic site still deprovisioning.
 *
 * The spec has already cancelled the plan, so deprovision is in flight; blocking
 * the `afterAll` on it burns minutes of the run per Atomic spec and still leaks
 * whenever deprovision outlasts the window. Recording the account instead lets
 * `reapPendingCloses` retry once the rest of the suite has run, spending the
 * remaining run time as the wait. Never throws.
 *
 * @param {string} pendingDir Directory where pending records are written.
 * @param {PendingClose} pending Account to close later.
 * @returns {boolean} Whether the record reached disk. A false here means the
 * account has no deferred owner, so the caller must fall back to a leak marker.
 */
export function recordPendingClose( pendingDir: string, pending: PendingClose ): boolean {
	try {
		mkdirSync( pendingDir, { recursive: true } );
		writeFileSync( pendingPath( pendingDir, pending.userID ), JSON.stringify( pending ) + '\n' );
		return true;
	} catch ( error ) {
		console.warn( `Failed to record pending close for user ${ pending.userID }: ${ error }` );
		return false;
	}
}

/**
 * Removes a pending-close record. Idempotent and never throws.
 *
 * @param {string} pendingDir Directory where pending records are written.
 * @param {number} userID The user ID.
 */
function clearPendingClose( pendingDir: string, userID: number ): void {
	try {
		rmSync( pendingPath( pendingDir, userID ), { force: true } );
	} catch ( error ) {
		console.warn( `Failed to clear pending close for user ${ userID }: ${ error }` );
	}
}

/**
 * Reads every pending-close record in `pendingDir`. Malformed records are skipped
 * with a warning rather than failing the whole reap.
 *
 * @param {string} pendingDir Directory where pending records are written.
 * @returns {PendingClose[]} The records that parsed.
 */
function readPendingCloses( pendingDir: string ): PendingClose[] {
	let entries: string[];
	try {
		entries = readdirSync( pendingDir ).filter( ( name ) => name.startsWith( 'pending-' ) );
	} catch {
		// No directory means nothing was deferred.
		return [];
	}

	const pending: PendingClose[] = [];
	for ( const entry of entries ) {
		let record: unknown;
		try {
			record = JSON.parse( readFileSync( path.join( pendingDir, entry ), 'utf8' ) );
		} catch ( error ) {
			console.warn( `Skipping unreadable pending close ${ entry }: ${ error }` );
			continue;
		}
		if ( ! isPendingClose( record ) ) {
			// Left in place on purpose: the CI check reports it, which is the only
			// remaining signal for an account whose identity we cannot recover.
			console.warn( `Skipping malformed pending close ${ entry }.` );
			continue;
		}
		pending.push( record );
	}
	return pending;
}

/**
 * Whether a value read back from disk is a usable pending-close record.
 *
 * A record can be truncated by a killed worker or left over in an older format,
 * and the reaper acts on every field: an empty token silently degrades into a
 * password login, and a non-object crashes the reap outright.
 *
 * @param {unknown} value Parsed record.
 * @returns {boolean} True when every field the reaper needs is present and usable.
 */
function isPendingClose( value: unknown ): value is PendingClose {
	if ( ! value || typeof value !== 'object' ) {
		return false;
	}
	const record = value as Record< string, unknown >;
	return (
		Number.isFinite( record.userID ) &&
		[ record.username, record.email, record.bearerToken ].every(
			( field ) => typeof field === 'string' && field.length > 0
		)
	);
}

/**
 * Hands a close blocked by Atomic deprovision to the end-of-run reaper.
 *
 * Falls back to a leak marker when the bearer token cannot be read, since without
 * it the reaper has no way to authenticate and the account would vanish silently.
 *
 * @param {RestAPIClient} client REST API client authenticated as the account.
 * @param {AccountDetails} accountDetails Identity of the account to close.
 * @param {string} leakDir Directory where leak markers are written.
 * @param {string} pendingDir Directory where pending records are written.
 */
async function deferClose(
	client: RestAPIClient,
	accountDetails: AccountDetails,
	leakDir: string,
	pendingDir: string
): Promise< void > {
	let bearerToken: string;
	try {
		bearerToken = await client.getBearerToken();
	} catch ( error ) {
		recordAccountLeak( leakDir, { ...accountDetails, error } );
		return;
	}

	const deferred = recordPendingClose( pendingDir, {
		userID: accountDetails.userID,
		username: accountDetails.username,
		email: accountDetails.email,
		bearerToken,
	} );

	if ( ! deferred ) {
		// Nothing owns the close now, so fall back to the pre-deferral contract:
		// report it as a leak rather than let the account vanish from CI.
		recordAccountLeak( leakDir, {
			...accountDetails,
			error: 'Atomic site still deprovisioning and the pending-close record could not be written.',
		} );
		return;
	}

	console.log(
		`[atomic-teardown] user ${ accountDetails.userID } is blocked by an Atomic site; deferring close to the end of the run.`
	);
}

/**
 * Retries every deferred account close, then converts whatever is still blocked
 * into a leak marker so CI reports it.
 *
 * Runs after the suite, when an Atomic site cancelled early in the run has had
 * the whole run to deprovision. Accounts are reaped concurrently so the total
 * wait is bounded by the slowest one rather than their sum. Each gets a fresh
 * deprovision window, so an account that is already free closes on the first
 * attempt and one that is not still has room to absorb a transient error.
 *
 * The pending record is cleared only once the account is accounted for - closed,
 * confirmed gone, or written out as a leak marker. Clearing it unconditionally
 * would discard the last evidence of an account whose marker failed to write,
 * and the record is also the CI backstop for a reap that never finished.
 *
 * Never throws: `globalTeardown` rejecting would fail an otherwise green run.
 *
 * @param {string} pendingDir Directory where pending records are written.
 * @param {string} leakDir Directory where leak markers are written.
 */
export async function reapPendingCloses( pendingDir: string, leakDir: string ): Promise< void > {
	const pending = readPendingCloses( pendingDir );
	if ( ! pending.length ) {
		return;
	}

	console.log( `[atomic-teardown] reaping ${ pending.length } deferred account close(s).` );

	const reaps = pending.map( async ( record ) => {
		const client = new RestAPIClient(
			{ username: record.username, password: '' },
			record.bearerToken
		);
		const accountDetails: AccountDetails = {
			userID: record.userID,
			username: record.username,
			email: record.email,
		};

		// The spec's cancel is best-effort (it warns and continues), so a run where
		// it failed leaves a deprovision that never started and a close that can
		// never succeed. Re-issuing it is a no-op once the plan is already gone. A
		// failure here is recorded, so the CI check still fails the build for it.
		let cancelError: unknown;
		try {
			await client.cancelAtomicPlan();
		} catch ( error ) {
			cancelError = error;
			console.warn( `Error re-cancelling Atomic plan for user ${ record.userID }: ${ error }` );
		}

		// No `pendingDir`: the reaper is the last stop, so it waits inline for the
		// full deprovision window rather than deferring again.
		const accountedFor = await closeAccountAndRecordLeak(
			client,
			{ ...accountDetails, cancelError },
			leakDir
		);

		if ( accountedFor ) {
			clearPendingClose( pendingDir, record.userID );
		} else {
			console.warn(
				`[atomic-teardown] user ${ record.userID } is neither closed nor leak-marked; keeping its pending record as the remaining evidence.`
			);
		}
	} );

	// `allSettled` so a single bad record cannot abandon the others mid-poll, and a
	// deadline so the reap cannot eat the CI build's remaining time: the leak-check
	// step runs after this and is the only thing that reports what was left behind.
	await Promise.race( [
		Promise.allSettled( reaps ),
		delay( REAP_TOTAL_TIMEOUT_MS, undefined, { ref: false } ),
	] );
}

/**
 * Closes a test account and maintains its teardown leak marker as CI evidence.
 *
 * Records a marker only when the account is confirmed to still exist after a
 * close that did not succeed: it probes `getMyAccountInformation` (which throws
 * on a dead token). A confirmed dead-token error means the account is already
 * gone (e.g. closed via the UI earlier in the test) -> not a leak, clear the
 * marker. Any other probe failure is treated conservatively as a possible leak
 * (recorded), so a transient error never silently drops a real leak. Never throws,
 * so it is safe to call from an `afterAll`.
 *
 * When `pendingDir` is given and the close is refused because the account's Atomic
 * site is still deprovisioning, the account is deferred to `reapPendingCloses`
 * rather than waited on here. Callers without a `pendingDir` (the reaper itself)
 * fall back to waiting inline.
 *
 * @param {RestAPIClient} client REST API client authenticated as the account.
 * @param {AccountDetails} accountDetails Identity of the account to close, plus any plan cancellation error to record.
 * @param {string} leakDir Directory where leak markers are written.
 * @param {string} [pendingDir] Directory where deferred closes are recorded.
 * @returns {Promise<boolean>} Whether the account ended up accounted for: closed,
 * confirmed already gone, deferred, or recorded as a leak. False means every
 * signal failed, so a caller holding its own evidence must keep it.
 */
export async function closeAccountAndRecordLeak(
	client: RestAPIClient,
	accountDetails: AccountDetails & Pick< AccountLeak, 'cancelError' >,
	leakDir: string,
	pendingDir?: string
): Promise< boolean > {
	const hasUserID = Number.isInteger( accountDetails.userID ) && accountDetails.userID > 0;
	const username =
		typeof accountDetails.username === 'string' ? accountDetails.username.trim() : '';
	const email = typeof accountDetails.email === 'string' ? accountDetails.email.trim() : '';

	if ( ! hasUserID || ! username || ! email ) {
		console.warn( 'Skipping remote account teardown: account identity is incomplete.' );
		if ( hasUserID || email ) {
			return recordAccountLeak( leakDir, {
				...( hasUserID ? { userID: accountDetails.userID } : {} ),
				username,
				email,
				error:
					'Remote teardown skipped because the signup response contained an incomplete account identity.',
			} );
		}
		// No recordable key: nothing to close and nothing that could be leaking.
		return true;
	}

	console.log( `Closing account ${ accountDetails.userID }.` );

	// Track the wait so the terminal `[atomic-teardown]` breadcrumb reports how
	// long the Atomic deprovision took, surfacing drift if that timing changes.
	const startedAt = Date.now();
	const atomicDeadline = startedAt + ATOMIC_DEPROVISION_TIMEOUT_MS;
	// Anchored to the first invalid_token response, not startedAt, so an Atomic
	// deprovision wait can't consume the token-propagation window before the
	// token race has even surfaced.
	let tokenDeadline: number | undefined;
	let closeError: unknown;
	let attempts = 0;
	let sawAtomicSite = false;
	for (;;) {
		attempts += 1;
		try {
			const response: AccountClosureResponse = await client.closeAccount( accountDetails );

			if ( response.success === true ) {
				if ( sawAtomicSite ) {
					console.log(
						`[atomic-teardown] user ${
							accountDetails.userID
						} closed after ${ attempts } attempt(s) over ${
							Date.now() - startedAt
						}ms of Atomic deprovision wait.`
					);
				}
				console.log( `Successfully deleted user ID ${ accountDetails.userID }` );
				clearAccountLeak( leakDir, accountDetails.userID );
				return true;
			}

			console.warn( `Failed to delete user ID ${ accountDetails.userID }` );
			console.warn( response );
			closeError = response;
		} catch ( error ) {
			console.warn( `Error closing account ${ accountDetails.userID }: ${ error }` );
			closeError = error;
		}

		let pollMs: number;
		if ( isActiveAtomicSiteError( closeError ) ) {
			// Hand the wait to the end-of-run reaper instead of holding the spec's
			// `afterAll` open while the site deprovisions.
			if ( pendingDir ) {
				await deferClose( client, accountDetails, leakDir, pendingDir );
				return true;
			}
			sawAtomicSite = true;
			if ( Date.now() >= atomicDeadline ) {
				break;
			}
			pollMs = ATOMIC_DEPROVISION_POLL_MS;
		} else if (
			isTransientInvalidTokenCloseResponse( closeError ) ||
			( await isTransientInvalidTokenCloseError( client, closeError, tokenDeadline !== undefined ) )
		) {
			if ( tokenDeadline === undefined ) {
				tokenDeadline = Date.now() + TOKEN_PROPAGATION_TIMEOUT_MS;
			}
			if ( Date.now() >= tokenDeadline ) {
				// The token was accepted, so the account is open: another rejection from
				// the probe below must not clear the leak.
				return recordAccountLeak( leakDir, { ...accountDetails, error: closeError } );
			}
			pollMs = TOKEN_PROPAGATION_POLL_MS;
		} else {
			break;
		}
		await new Promise( ( resolve ) => setTimeout( resolve, pollMs ) );
	}

	try {
		await client.getMyAccountInformation();
		// Account still exists and we failed to close it: a real leak.
		return recordAccountLeak( leakDir, { ...accountDetails, error: closeError } );
	} catch ( probeError ) {
		if ( isAccountClosedError( probeError ) ) {
			// Dead token: the account is already gone. Not a leak.
			clearAccountLeak( leakDir, accountDetails.userID );
			return true;
		}
		// Could not confirm the account is gone (transient/network error).
		// Be conservative and record so the CI check does not miss a real leak.
		return recordAccountLeak( leakDir, { ...accountDetails, error: closeError } );
	}
}
