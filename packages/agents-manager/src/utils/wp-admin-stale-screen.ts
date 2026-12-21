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
 * typed or changed something since it loaded, which a reload would discard:
 * then the chat offers the reload with the card that lists the changes
 * (`components/stale-screen-reload`), where the user is looking, rather than in
 * a notice on a screen they aren't.
 */
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
	type SiteChangedDetail,
} from './agent-activity-events';
import { isEditorPage } from './is-editor-page';

// Long enough to read the end of the reply before the screen goes, and for a
// turn that continues on its own to start again first.
const RELOAD_DELAY_MS = 1500;

/** The screen's own content: the chat and the admin bar sit outside it. */
const SCREEN_SELECTOR = '#wpbody-content';

/** A reload the user has to choose, as it would cost them something. */
export interface PendingReload {
	/** The card to offer it with: the latest one that listed a change. */
	surfaceId: string;
	/** Whether the screen has edits the reload would discard, or the user only typed in the chat. */
	hasUnsavedEdits: boolean;
	reload: () => void;
}

let pendingReload: PendingReload | null = null;
const subscribers = new Set< () => void >();

function setPendingReload( next: PendingReload | null ): void {
	pendingReload = next;
	subscribers.forEach( ( notify ) => notify() );
}

/** The reload waiting on the user, if any. The same object until it changes, for `useSyncExternalStore`. */
export function getPendingReload(): PendingReload | null {
	return pendingReload;
}

/**
 * Hear about the pending reload changing.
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
 * @returns Stops it, removing its listeners and any reload it was offering.
 */
export function installWpAdminStaleScreen(
	reload: () => void = () => window.location.reload()
): () => void {
	let staleSurfaceId: string | undefined;
	let isTurnActive = false;
	let hasUnsavedEdits = false;
	let hasTypedSinceStale = false;
	let timer: ReturnType< typeof setTimeout > | undefined;

	const settle = () => {
		timer = undefined;

		// The editors show the agent's changes themselves, and hold unsaved work a reload would lose.
		if ( ! staleSurfaceId || isTurnActive || isEditorPage() ) {
			return;
		}

		if ( hasUnsavedEdits || hasTypedSinceStale ) {
			setPendingReload( { surfaceId: staleSurfaceId, hasUnsavedEdits, reload } );
			return;
		}

		reload();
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
		if ( event.target instanceof Element && event.target.closest( SCREEN_SELECTOR ) ) {
			hasUnsavedEdits = true;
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
		clearTimeout( timer );
		window.removeEventListener( SITE_CHANGED_EVENT, onSiteChanged );
		window.removeEventListener( AGENT_TURN_STARTED_EVENT, onTurnStarted );
		window.removeEventListener( AGENT_TURN_ENDED_EVENT, onTurnEnded );
		document.removeEventListener( 'input', onInput, true );
		document.removeEventListener( 'change', onInput, true );
		setPendingReload( null );
	};
}
