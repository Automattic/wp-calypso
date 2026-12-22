/**
 * Brings a wp-admin screen up to date after the agent saved changes from the
 * backend.
 *
 * wp-admin screens are rendered on the server, so nothing on one moves when the
 * agent writes: a posts list keeps its old rows, a settings form its old values.
 * Syncing each screen by hand would mean one integration per screen, including
 * every plugin's. A reload is the one thing that is right on all of them, and
 * the chat comes back with its conversation after it.
 *
 * So once the turn has ended, the screen reloads. It doesn't when the user has
 * typed or changed something since it loaded, which a reload would discard.
 * A screen with unsaved edits has its untouched fields refreshed in place
 * instead (`wp-admin-refresh-fields.ts`), so that saving it doesn't send the
 * old values back over the agent's change. Where that finds nothing to
 * refresh, and when the user only typed in the chat, the chat offers the
 * reload. Either way the card that lists the changes says so
 * (`components/saved-changes`), where the user is looking, rather than a
 * notice on a screen they aren't.
 */
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
	type SiteChangedDetail,
} from './agent-activity-events';
import { isEditorPage } from './is-editor-page';
import { fetchCurrentScreen, refreshFields, SCREEN_SELECTOR } from './wp-admin-refresh-fields';

// Long enough to read the end of the reply before the screen goes, and for a
// turn that continues on its own to start again first.
const RELOAD_DELAY_MS = 1500;

/** What the card says about a screen that couldn't simply reload, as that would cost the user something. */
export interface PendingReload {
	/** The card that listed the change. */
	surfaceId: string;
	/** Whether the screen has edits the reload would discard, or the user only typed in the chat. */
	hasUnsavedEdits: boolean;
	/**
	 * Where the screen's fields stand: `stale` still shows the old state, so the reload is offered;
	 * `refreshed` took the change in place; `conflict` did too, except in a field the user edited,
	 * where saving replaces the change.
	 */
	fields: 'stale' | 'refreshed' | 'conflict';
	reload: () => void;
}

let pendingReloads: PendingReload[] = [];
const subscribers = new Set< () => void >();

function setPendingReloads( next: PendingReload[] ): void {
	pendingReloads = next;
	subscribers.forEach( ( notify ) => notify() );
}

/**
 * Add the latest change's. An earlier card keeps its own while it still holds: a conflict until
 * saving the screen would no longer replace that change, and a reload until the fields are refreshed.
 */
function addPendingReload( next: PendingReload, hasConflict: boolean ): void {
	const earlier = pendingReloads.filter(
		( { surfaceId, fields } ) =>
			surfaceId !== next.surfaceId &&
			( fields === 'conflict' ? hasConflict : fields === 'stale' && next.fields === 'stale' )
	);

	setPendingReloads( [ ...earlier, next ] );
}

/**
 * What a card says about the screen, if anything. The same object until it changes, for
 * `useSyncExternalStore`.
 * @param surfaceId The card's surface ID.
 */
export function getPendingReload( surfaceId?: string ): PendingReload | null {
	return pendingReloads.find( ( pending ) => pending.surfaceId === surfaceId ) ?? null;
}

/**
 * Hear about the pending reloads changing.
 * @param notify Called on each change.
 * @returns Stops the calls.
 */
export function subscribeToPendingReload( notify: () => void ): () => void {
	subscribers.add( notify );

	return () => {
		subscribers.delete( notify );
	};
}

/**
 * Start keeping this wp-admin screen up to date with the agent's saved changes.
 * @param reload How to reload the screen, replaceable in tests.
 * @param fetchScreen How to get the screen's current HTML, or `null` when it can't be had.
 * @returns Stops it, removing its listeners and any reload it was offering.
 */
export function installWpAdminStaleScreen(
	reload: () => void = () => window.location.reload(),
	fetchScreen: () => Promise< string | null > = fetchCurrentScreen
): () => void {
	let staleSurfaceId: string | undefined;
	let isTurnActive = false;
	let hasUnsavedEdits = false;
	let hasTypedSinceStale = false;
	let isRefreshing = false;
	let isInstalled = true;
	let timer: ReturnType< typeof setTimeout > | undefined;

	const settle = async () => {
		timer = undefined;

		// The editors show the agent's changes themselves, and hold unsaved work a reload would lose.
		if ( ! staleSurfaceId || isTurnActive || isEditorPage() ) {
			return;
		}

		if ( ! hasUnsavedEdits && ! hasTypedSinceStale ) {
			reload();
			return;
		}

		const surfaceId = staleSurfaceId;
		let fields: PendingReload[ 'fields' ] = 'stale';
		let hasConflict = true;

		if ( hasUnsavedEdits ) {
			const html = await fetchScreen();

			// A later change, or a new turn, settles again by itself.
			if ( ! isInstalled || isTurnActive || surfaceId !== staleSurfaceId ) {
				return;
			}

			if ( html ) {
				isRefreshing = true;
				const result = refreshFields( html );
				isRefreshing = false;
				hasConflict = result.hasConflict;

				if ( result.conflicts > 0 ) {
					fields = 'conflict';
				} else if ( result.refreshed > 0 ) {
					fields = 'refreshed';
				}
			}
		}

		// The fields are up to date, so a later turn that saves nothing must not check them again and
		// change the note.
		if ( fields !== 'stale' ) {
			staleSurfaceId = undefined;
		}

		addPendingReload( { surfaceId, hasUnsavedEdits, fields, reload }, hasConflict );
	};

	const schedule = () => {
		clearTimeout( timer );
		timer = setTimeout( settle, RELOAD_DELAY_MS );
	};

	const onSiteChanged = ( event: Event ) => {
		staleSurfaceId = ( event as CustomEvent< SiteChangedDetail > ).detail.surfaceId;
		schedule();
	};

	const onTurnStarted = () => {
		isTurnActive = true;
		clearTimeout( timer );
	};

	const onTurnEnded = () => {
		isTurnActive = false;

		if ( staleSurfaceId ) {
			schedule();
		}
	};

	// Typing in the screen's fields is unsaved work. Typing anywhere once the screen is stale,
	// the chat's own input included, means the user has moved on: reloading would interrupt them.
	const onInput = ( event: Event ) => {
		// A refreshed field announces its new value, which isn't the user's doing.
		if ( isRefreshing ) {
			return;
		}

		if ( event.target instanceof Element && event.target.closest( SCREEN_SELECTOR ) ) {
			if ( ! hasUnsavedEdits ) {
				hasUnsavedEdits = true;
				// A reload already on offer would now discard the edit, so its card has to say so.
				setPendingReloads(
					pendingReloads.map( ( pending ) => ( { ...pending, hasUnsavedEdits } ) )
				);
			}
		} else if ( staleSurfaceId ) {
			hasTypedSinceStale = true;
		}
	};

	window.addEventListener( SITE_CHANGED_EVENT, onSiteChanged );
	window.addEventListener( AGENT_TURN_STARTED_EVENT, onTurnStarted );
	window.addEventListener( AGENT_TURN_ENDED_EVENT, onTurnEnded );
	document.addEventListener( 'input', onInput, true );
	document.addEventListener( 'change', onInput, true );

	return () => {
		isInstalled = false;
		clearTimeout( timer );
		window.removeEventListener( SITE_CHANGED_EVENT, onSiteChanged );
		window.removeEventListener( AGENT_TURN_STARTED_EVENT, onTurnStarted );
		window.removeEventListener( AGENT_TURN_ENDED_EVENT, onTurnEnded );
		document.removeEventListener( 'input', onInput, true );
		document.removeEventListener( 'change', onInput, true );
		setPendingReloads( [] );
	};
}
