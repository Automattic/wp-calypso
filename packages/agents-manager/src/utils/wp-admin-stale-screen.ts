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
 * then a notice says the screen is out of date and offers the reload.
 */
import { __ } from '@wordpress/i18n';
import {
	AGENT_TURN_ENDED_EVENT,
	AGENT_TURN_STARTED_EVENT,
	SITE_CHANGED_EVENT,
} from './agent-activity-events';
import { isEditorPage } from './is-editor-page';

const NOTICE_ID = 'agents-manager-stale-screen-notice';

// Long enough to read the end of the reply before the screen goes, and for a
// turn that continues on its own to start again first.
const RELOAD_DELAY_MS = 1500;

/** The screen's own content: the chat and the admin bar sit outside it. */
const SCREEN_SELECTOR = '#wpbody-content';

function showNotice( reload: () => void ): void {
	if ( document.getElementById( NOTICE_ID ) ) {
		return;
	}

	const screen = document.querySelector( SCREEN_SELECTOR );

	if ( ! screen ) {
		return;
	}

	const notice = document.createElement( 'div' );
	notice.id = NOTICE_ID;
	notice.className = 'notice notice-info';

	const paragraph = document.createElement( 'p' );
	paragraph.textContent =
		__(
			'The assistant changed your site, so this screen may be out of date. Reloading discards anything you haven’t saved here.',
			__i18n_text_domain__
		) + ' ';

	const button = document.createElement( 'button' );
	button.type = 'button';
	button.className = 'button button-small';
	button.textContent = __( 'Reload', __i18n_text_domain__ );
	button.addEventListener( 'click', reload );

	paragraph.append( button );
	notice.append( paragraph );

	// Where core's `common.js` moves a screen's notices: under its heading.
	const headerEnd = screen.querySelector( '.wp-header-end' );
	const heading = screen.querySelector( '.wrap h1, .wrap h2' );

	if ( headerEnd ) {
		headerEnd.after( notice );
	} else if ( heading ) {
		heading.after( notice );
	} else {
		screen.prepend( notice );
	}
}

/**
 * Start keeping this wp-admin screen up to date with the agent's saved changes.
 * @param reload How to reload the screen, replaceable in tests.
 * @returns Stops it, removing its listeners and its notice.
 */
export function installWpAdminStaleScreen(
	reload: () => void = () => window.location.reload()
): () => void {
	let isStale = false;
	let isTurnActive = false;
	let hasUnsavedInput = false;
	let timer: ReturnType< typeof setTimeout > | undefined;

	const settle = () => {
		timer = undefined;

		// The editors show the agent's changes themselves, and hold unsaved work a reload would lose.
		if ( ! isStale || isTurnActive || isEditorPage() ) {
			return;
		}

		if ( hasUnsavedInput ) {
			showNotice( reload );
			return;
		}

		reload();
	};

	const schedule = () => {
		clearTimeout( timer );
		timer = setTimeout( settle, RELOAD_DELAY_MS );
	};

	const onSiteChanged = () => {
		isStale = true;
		schedule();
	};

	const onTurnStarted = () => {
		isTurnActive = true;
		clearTimeout( timer );
	};

	const onTurnEnded = () => {
		isTurnActive = false;

		if ( isStale ) {
			schedule();
		}
	};

	// Typing in the screen's fields is unsaved work. Typing anywhere once the screen is stale,
	// the chat's own input included, means the user has moved on: reloading would interrupt them.
	const onInput = ( event: Event ) => {
		const isInScreen =
			event.target instanceof Element && Boolean( event.target.closest( SCREEN_SELECTOR ) );

		if ( isInScreen || isStale ) {
			hasUnsavedInput = true;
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
		document.getElementById( NOTICE_ID )?.remove();
	};
}
