import { useSyncExternalStore } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import {
	getScreenState,
	subscribeToScreenStates,
	toggleConflict,
	type ScreenState,
} from '../../utils/wp-admin-screen-sync';
import './style.scss';

interface SavedChangeLink {
	label: string;
	url: string;
}

interface SavedChange {
	summary: string;
	links?: SavedChangeLink[];
}

interface Props {
	/**
	 * What the agent saved from the backend in the turn, from wpcom's `queue_saved_changes_card()`.
	 * The catalog requires it; it's optional here only for `lazyWithRetry()`.
	 */
	changes?: SavedChange[];
	/** The surface the card sits on, which the open screen's state is keyed by. */
	surfaceId?: string;
}

/**
 * Whether the URL is the page the user has open. That page's own URL may carry more, such as
 * `settings-updated` after a save, but with a `page` it's a plugin's page.
 */
function isCurrentPage( url: URL ): boolean {
	const current = new URL( window.location.href );

	return (
		url.pathname === current.pathname &&
		url.searchParams.get( 'page' ) === current.searchParams.get( 'page' ) &&
		Array.from( url.searchParams ).every(
			( [ name, value ] ) => current.searchParams.get( name ) === value
		)
	);
}

function parseUrl( url: string ): URL | undefined {
	try {
		return new URL( url, window.location.origin );
	} catch {
		return undefined;
	}
}

/**
 * A link's URL when it leads to another page of this site, or `undefined`. Links come from the
 * backend and name the site's own screens and posts, so anything else isn't made a link.
 */
function getLinkUrl( url: string ): string | undefined {
	const parsed = parseUrl( url );

	return parsed?.origin === window.location.origin && ! isCurrentPage( parsed )
		? parsed.href
		: undefined;
}

/** Screens that also show what a link leads to, by the link's screen. */
const RELATED_SCREENS: Array< [ link: RegExp, screen: RegExp ] > = [
	[ /\/post\.php$/, /\/edit\.php$/ ],
	[ /\/plugins\.php$/, /\/(plugin-install|update-core)\.php$/ ],
];

/**
 * Whether the open page may show the change, going by its links. A change without links could be on
 * any page.
 */
function mayShowChange( { links = [] }: SavedChange ): boolean {
	return (
		links.length === 0 ||
		links.some( ( link ) => {
			const url = parseUrl( link.url );

			return (
				url &&
				( isCurrentPage( url ) ||
					RELATED_SCREENS.some(
						( [ linkScreen, screen ] ) =>
							linkScreen.test( url.pathname ) && screen.test( window.location.pathname )
					) )
			);
		} )
	);
}

/** What to tell the user about the screen they have open, and what they can do about it. */
function getScreenMessage( screenState: ScreenState ): {
	note: string;
	action?: { label: string; onClick: () => void };
} {
	const { status, hasUnsavedEdits, conflict, reload } = screenState;
	const onClick = () => toggleConflict( screenState );

	if ( status === 'conflict' ) {
		return {
			note: conflict?.label
				? sprintf(
						/* translators: %s: The name of a form field, such as "Tagline". */
						__(
							'You also edited “%s”. Saving will replace the agent’s change.',
							__i18n_text_domain__
						),
						conflict.label
					)
				: __(
						'You also edited what the agent changed. Saving will replace the agent’s change.',
						__i18n_text_domain__
					),
			action: { label: __( 'Use agent’s change', __i18n_text_domain__ ), onClick },
		};
	}

	if ( status === 'resolved' ) {
		return {
			note: conflict?.label
				? sprintf(
						/* translators: %s: The name of a form field, such as "Tagline". */
						__( '“%s” now shows the agent’s change.', __i18n_text_domain__ ),
						conflict.label
					)
				: __( 'This page now shows the agent’s change.', __i18n_text_domain__ ),
			action: { label: __( 'Restore my edit', __i18n_text_domain__ ), onClick },
		};
	}

	if ( status === 'refreshed' ) {
		return {
			note: __(
				'This page is up to date. Your unsaved edits are still here.',
				__i18n_text_domain__
			),
		};
	}

	return {
		note: hasUnsavedEdits
			? __(
					'This page may be out of date. Reloading will discard your unsaved edits.',
					__i18n_text_domain__
				)
			: __( 'This page may be out of date.', __i18n_text_domain__ ),
		action: { label: __( 'Reload page', __i18n_text_domain__ ), onClick: reload },
	};
}

function ChangeItem( {
	change,
	screenState,
}: {
	change: SavedChange;
	/** Where the open screen stands, on the one change that says so. */
	screenState: ScreenState | null;
} ) {
	const message = screenState && getScreenMessage( screenState );

	return (
		<li className="agents-manager-saved-changes__item">
			<Icon className="agents-manager-saved-changes__icon" icon={ check } />
			<span className="agents-manager-saved-changes__text">
				<span className="agents-manager-saved-changes__summary">{ change.summary }</span>
				{ message && (
					<span className="agents-manager-saved-changes__note" role="status">
						{ message.note }
					</span>
				) }
				<span className="agents-manager-saved-changes__actions">
					{ message?.action && (
						<button
							type="button"
							className="agents-manager-saved-changes__action"
							onClick={ message.action.onClick }
						>
							{ message.action.label }
						</button>
					) }
					{ change.links?.map( ( link ) => {
						const href = getLinkUrl( link.url );

						return href ? (
							<a key={ link.label } className="agents-manager-saved-changes__action" href={ href }>
								{ link.label }
							</a>
						) : null;
					} ) }
				</span>
			</span>
		</li>
	);
}

/**
 * The `AgentsManagerSavedChanges` surface component: lists what the agent saved from the backend in a
 * turn, each change with its links. On a wp-admin screen that couldn't reload by itself, the last
 * change also says where that screen stands (`utils/wp-admin-screen-sync.ts`).
 */
export default function SavedChanges( { changes = [], surfaceId }: Props ) {
	const screenState = useSyncExternalStore( subscribeToScreenStates, () =>
		getScreenState( surfaceId )
	);
	// A reload is worth offering only where the change may show.
	const isUnrelated = screenState?.status === 'stale' && ! changes.some( mayShowChange );

	return (
		<div className="agents-manager-saved-changes">
			<ul
				className="agents-manager-saved-changes__list"
				aria-label={ __( 'Saved to your site', __i18n_text_domain__ ) }
			>
				{ changes.map( ( change, index ) => (
					<ChangeItem
						key={ index }
						change={ change }
						screenState={ isUnrelated || index < changes.length - 1 ? null : screenState }
					/>
				) ) }
			</ul>
		</div>
	);
}
