/**
 * Brings a wp-admin screen up to date after the agent saved changes from the backend. A reload is the
 * one thing that is right on every screen, plugins' included, so that is the default. Where it would
 * cost the user their input, the card that lists the changes (`components/saved-changes`) says where
 * the screen stands instead.
 */
import { select } from '@wordpress/data';
import { CHAT_INPUT_SELECTOR } from '../constants';
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
	type SiteChangedDetail,
} from './agent-activity-events';
import { isEditorPage } from './is-editor-page';
import { recordAgentsManagerTracksEvent } from './tracks';
import {
	fetchCurrentScreen,
	isChoice,
	readScreenValues,
	refreshFields,
	SCREEN_OPTIONS_SELECTOR,
	SCREEN_SELECTOR,
	type FetchedScreen,
	type FieldConflict,
	type RefreshedFields,
} from './wp-admin-screen-fields';

// Long enough to read the end of the reply before the screen goes, and for a
// turn that continues on its own to start again first.
const RELOAD_DELAY_MS = 1500;

// An image waiting in Agenttic's chat input to be sent.
const ATTACHED_IMAGE_SELECTOR = '[data-slot="image-uploader"] img';

// What a user can start editing the screen with. A click can come alone, from assistive technology.
const INTERACTION_EVENTS = [ 'pointerdown', 'keydown', 'click' ];

/** What a card says about a screen that couldn't reload by itself. */
export interface ScreenState {
	/** The card that listed the change. */
	surfaceId: string;
	/** Whether the screen has edits a reload would discard. */
	hasUnsavedEdits: boolean;
	/**
	 * `stale` may show the old state, so the reload is offered; `gone` can't be loaded again, so it
	 * isn't; `refreshed` took the change in place; `conflict` did too, except where the user's edit
	 * stands, and saving replaces the change; `resolved` is a conflict where the user took the change.
	 */
	status: 'stale' | 'gone' | 'refreshed' | 'conflict' | 'resolved';
	reload: () => void;
	/** The edits a `conflict` or `resolved` is about. */
	conflict?: FieldConflict;
	/** Puts the edits back after a `resolved`. */
	restoreEdits?: () => void;
}

let screenStates: ScreenState[] = [];
const subscribers = new Set< () => void >();

function setScreenStates( next: ScreenState[] ): void {
	screenStates = next;
	subscribers.forEach( ( notify ) => notify() );
}

/**
 * Add the latest card's state. An earlier card keeps its own while it still holds: a reload until the
 * fields are refreshed, a conflict until none stands or a later one covers it too, and a resolved
 * conflict for as long as the user can go back on it.
 */
function addScreenState( next: ScreenState, hasConflict: boolean ): void {
	const isStillCurrent = {
		stale: next.status === 'stale',
		gone: false,
		refreshed: false,
		conflict: hasConflict && next.status !== 'conflict',
		resolved: true,
	};
	const earlier = screenStates.filter(
		( { surfaceId, status } ) => surfaceId !== next.surfaceId && isStillCurrent[ status ]
	);

	setScreenStates( [ ...earlier, next ] );
}

function updateScreenState( surfaceId: string, update: Partial< ScreenState > ): void {
	setScreenStates(
		screenStates.map( ( state ) =>
			state.surfaceId === surfaceId ? { ...state, ...update } : state
		)
	);
}

/** Switch a card's conflicting fields to the agent's change, or back to the user's edits. */
export function toggleConflict( { surfaceId, conflict, restoreEdits }: ScreenState ): void {
	if ( restoreEdits ) {
		// First, as an event from a restored field drops a card that is still `resolved`.
		updateScreenState( surfaceId, { status: 'conflict', restoreEdits: undefined } );
		restoreEdits();
	} else {
		updateScreenState( surfaceId, {
			status: 'resolved',
			restoreEdits: conflict?.applySaved(),
		} );
	}
}

/**
 * What a card says about the screen, if anything. The same object until it changes, for
 * `useSyncExternalStore`.
 * @param surfaceId The card's surface ID.
 */
export function getScreenState( surfaceId?: string ): ScreenState | null {
	return screenStates.find( ( state ) => state.surfaceId === surfaceId ) ?? null;
}

/**
 * Hear about any card's state changing.
 * @param notify Called on each change.
 * @returns Stops the calls.
 */
export function subscribeToScreenStates( notify: () => void ): () => void {
	subscribers.add( notify );

	return () => {
		subscribers.delete( notify );
	};
}

/** Where the screen stands after its fields were refreshed. `null` means they couldn't be. */
function getRefreshOutcome( result: RefreshedFields | null ): {
	status: ScreenState[ 'status' ];
	conflict?: FieldConflict;
	hasConflict: boolean;
} {
	if ( ! result ) {
		// An earlier conflict stands until a refresh shows otherwise.
		return { status: 'stale', hasConflict: true };
	}

	const hasConflict = result.conflict !== null;

	// Only a reload brings such a field up to date, whatever else the refresh did.
	if ( result.hasStaleField ) {
		return { status: 'stale', hasConflict };
	}

	if ( result.conflict && result.hasNewConflict ) {
		return { status: 'conflict', conflict: result.conflict, hasConflict };
	}

	return { status: result.refreshedCount > 0 ? 'refreshed' : 'stale', hasConflict };
}

function isTextInput( element: Element ): element is HTMLInputElement | HTMLTextAreaElement {
	return (
		element instanceof HTMLTextAreaElement ||
		( element instanceof HTMLInputElement && ! isChoice( element ) )
	);
}

/**
 * Start keeping this wp-admin screen up to date with the agent's saved changes.
 * @param reload How to reload the screen, replaceable in tests.
 * @param fetchScreen How to fetch the screen again, replaceable in tests.
 * @returns Stops it, removing its listeners and any reload it was offering.
 */
export function installWpAdminScreenSync(
	reload: () => void = () => window.location.reload(),
	fetchScreen: () => Promise< FetchedScreen > = fetchCurrentScreen
): () => void {
	let staleSurfaceId: string | undefined;
	let isTurnActive = false;
	let hasUnsavedEdits = false;
	let untouchedValues: string | undefined;
	let isRefreshing = false;
	let isInstalled = true;
	let timer: ReturnType< typeof setTimeout > | undefined;
	const outsideInputs = new Set< HTMLInputElement | HTMLTextAreaElement >();

	// Some edits fire no event here: a script sets the field, as the site icon's picker does, the user
	// types in a visual editor's frame, or the screen keeps them in a store, as the widgets editor does.
	const hasSilentEdits = () =>
		( untouchedValues !== undefined && readScreenValues() !== untouchedValues ) ||
		window.tinymce?.editors?.some( ( editor ) => editor.isDirty() ) ||
		select( 'core' )?.__experimentalGetDirtyEntityRecords().length > 0;

	// A message still to be sent, which a clicked suggestion also fills in without an event, or an
	// entry in a dialog.
	const hasOutsideInput = () =>
		!! document.querySelector< HTMLTextAreaElement >( CHAT_INPUT_SELECTOR )?.value ||
		Array.from( outsideInputs ).some(
			( { isConnected, value, defaultValue } ) =>
				isConnected && ( value !== '' || defaultValue !== '' )
		) ||
		document.querySelector( ATTACHED_IMAGE_SELECTOR ) !== null;

	const isUploadingMedia = () => !! window.wp?.Uploader?.queue?.length;

	const markEdited = () => {
		hasUnsavedEdits = true;
		// A reload already on offer would now discard the edit, so its card has to say so.
		setScreenStates( screenStates.map( ( state ) => ( { ...state, hasUnsavedEdits } ) ) );
	};

	const settle = async () => {
		timer = undefined;

		// The editors show the agent's changes themselves, and hold unsaved work a reload would lose.
		if ( ! staleSurfaceId || isTurnActive || isEditorPage() ) {
			return;
		}

		const surfaceId = staleSurfaceId;
		// Before a reload too: one that lands on an error page would take the chat away.
		const screen = await fetchScreen();

		// A later change, turn or edit settles again by itself.
		if ( ! isInstalled || isTurnActive || timer || surfaceId !== staleSurfaceId ) {
			return;
		}

		if ( ! hasUnsavedEdits && hasSilentEdits() ) {
			markEdited();
		}

		// A URL with a nonce may do something on load, which only the user should repeat.
		const isReloadSafe =
			screen.status === 'available' &&
			! hasUnsavedEdits &&
			! hasOutsideInput() &&
			! isUploadingMedia() &&
			! new URLSearchParams( window.location.search ).has( '_wpnonce' );

		if ( isReloadSafe ) {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_wp_admin_screen_synced', {
				surface_id: surfaceId,
				outcome: 'reloaded',
				has_unsaved_edits: false,
			} );
			reload();
			return;
		}

		isRefreshing = true;
		const result = hasUnsavedEdits && screen.html ? refreshFields( screen.html ) : null;
		isRefreshing = false;

		const { status, conflict, hasConflict } =
			screen.status === 'gone'
				? { status: 'gone' as const, conflict: undefined, hasConflict: false }
				: getRefreshOutcome( result );

		// A stale screen settles again after each turn, which is worth recording only when it changed.
		if ( getScreenState( surfaceId )?.status !== status ) {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_wp_admin_screen_synced', {
				surface_id: surfaceId,
				outcome: status,
				has_unsaved_edits: hasUnsavedEdits,
				// Unset when there was nothing to refresh, or no screen to refresh it from.
				refreshed_count: result?.refreshedCount,
				has_stale_field: result?.hasStaleField,
			} );
		}

		// Fields that are up to date must not be checked again after a turn that saves nothing, which
		// would change the note. A screen that is gone may come back, as an error can pass.
		if ( status !== 'stale' && status !== 'gone' ) {
			staleSurfaceId = undefined;
		}

		addScreenState( { surfaceId, hasUnsavedEdits, status, reload, conflict }, hasConflict );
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

	// Read before the user's first action, not on load, as the screen's own scripts still fill its
	// fields then.
	const onInteraction = ( { target }: Event ) => {
		if ( target instanceof Element && target.closest( SCREEN_SELECTOR ) ) {
			untouchedValues ??= readScreenValues();
		}
	};

	const onInput = ( event: Event ) => {
		const { target } = event;

		// A refreshed field announces its new value, which isn't the user's doing.
		if ( isRefreshing || ! ( target instanceof Element ) ) {
			return;
		}

		if ( ! target.closest( SCREEN_SELECTOR ) ) {
			if ( isTextInput( target ) ) {
				outsideInputs.add( target );
			}

			return;
		}

		if ( target.closest( SCREEN_OPTIONS_SELECTOR ) ) {
			return;
		}

		// Once the user has edited every field again, there is nothing to go back on.
		setScreenStates(
			screenStates.filter(
				( { status, conflict } ) => status !== 'resolved' || conflict?.hasSavedValue()
			)
		);

		if ( ! hasUnsavedEdits ) {
			markEdited();
			// Saving the screen would now send its old values back, so its fields have to catch up.
			schedule();
		}
	};

	window.addEventListener( SITE_CHANGED_EVENT, onSiteChanged );
	window.addEventListener( AGENT_TURN_STARTED_EVENT, onTurnStarted );
	window.addEventListener( AGENT_TURN_ENDED_EVENT, onTurnEnded );
	INTERACTION_EVENTS.forEach( ( name ) => document.addEventListener( name, onInteraction, true ) );
	document.addEventListener( 'input', onInput, true );
	document.addEventListener( 'change', onInput, true );

	return () => {
		isInstalled = false;
		clearTimeout( timer );
		window.removeEventListener( SITE_CHANGED_EVENT, onSiteChanged );
		window.removeEventListener( AGENT_TURN_STARTED_EVENT, onTurnStarted );
		window.removeEventListener( AGENT_TURN_ENDED_EVENT, onTurnEnded );
		INTERACTION_EVENTS.forEach( ( name ) =>
			document.removeEventListener( name, onInteraction, true )
		);
		document.removeEventListener( 'input', onInput, true );
		document.removeEventListener( 'change', onInput, true );
		setScreenStates( [] );
	};
}
