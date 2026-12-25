import { withDeadline } from './lib/with-deadline';
import type { RestAPIClient } from './rest-api-client';

// The invites endpoints accept at most 100 invites per request.
const MAX_INVITES = 100;

// Far longer than any run, so an invite this old is a leak, never in use.
const LEAKED_INVITE_AGE_MS = 24 * 60 * 60 * 1000;

// `sendRequest` issues bare `fetch` calls that can stall. Cap the cleanup so it
// cannot use up the time of the hook it runs in, which would fail the run.
const CLEANUP_TIMEOUT_MS = 15 * 1000;

/**
 * Deletes the pending invites a suite created, plus any other invite left pending
 * on the site for over 24 hours: a run that dies, or whose invited user signs up
 * without accepting, leaks its invite, and a later run removes it here.
 *
 * Meant for `afterAll`: it is a no-op for a suite that created no invites, takes
 * at most 15 seconds, and logs failures instead of throwing.
 *
 * @param {RestAPIClient} client Client of a user who can manage the site's invites.
 * Pass the one the suite already used, to save a login.
 * @param {number} siteID ID of the site the invites were created on.
 * @param {string[]} createdEmails Emails the suite invited.
 */
export async function cleanUpInvites(
	client: RestAPIClient,
	siteID: number,
	createdEmails: string[]
): Promise< void > {
	if ( ! createdEmails.length ) {
		return;
	}

	let stopped = false;
	const cleanup = async () => {
		const pending = ( await client.getInvites( siteID, MAX_INVITES ) ).filter(
			( invite ) => invite.is_pending
		);
		const own = pending.filter( ( invite ) =>
			createdEmails.some( ( email ) => email === invite.user.email )
		);
		const leaked = pending.filter(
			( invite ) => Date.now() - Date.parse( invite.invite_date ) > LEAKED_INVITE_AGE_MS
		);
		const keys = [ ...own, ...leaked ].map( ( invite ) => invite.invite_key );

		if ( stopped || ! keys.length ) {
			return;
		}

		const { deleted, invalid } = await client.deleteInvites( siteID, keys );

		const swept = leaked.filter( ( invite ) => deleted.includes( invite.invite_key ) );
		if ( swept.length ) {
			log( siteID, `swept ${ swept.length } leaked invite(s)` );
		}

		// A leaked invite is invalid when a concurrent run swept it first.
		const failed = own
			.map( ( invite ) => invite.invite_key )
			.filter( ( key ) => invalid.includes( key ) );
		if ( failed.length ) {
			log( siteID, `could not delete ${ failed.length } invite(s): ${ failed.join( ', ' ) }` );
		}
	};

	try {
		await withDeadline( cleanup(), CLEANUP_TIMEOUT_MS );
	} catch ( error ) {
		stopped = true;
		log( siteID, `failed: ${ error }` );
	}
}

/**
 * Writes a cleanup message to the build log.
 */
function log( siteID: number, message: string ): void {
	process.stderr.write( `[invite-cleanup] site ${ siteID }: ${ message }\n` );
}
