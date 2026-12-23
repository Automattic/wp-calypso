import { useSyncExternalStore } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { getOtherPageUrl, mayShowOnCurrentPage } from '../../utils/saved-change-links';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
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
	 * What the agent saved from the backend in the turn, from wpcom's `take_saved_changes_card()`.
	 * The catalog requires it; it's optional here only for `lazyWithRetry()`.
	 */
	changes?: SavedChange[];
	/** The surface the card sits on, which the open screen's state is keyed by. */
	surfaceId?: string;
}

/** What the user can do on the card, as Tracks names it. */
type CardAction = 'reload_page' | 'use_agent_change' | 'restore_edit' | 'open_link';

/** What to tell the user about the screen they have open, and what they can do about it. */
function getScreenMessage( screenState: ScreenState ): {
	note: string;
	action?: { name: CardAction; label: string; onClick: () => void };
} {
	const { status, hasUnsavedEdits, conflict, reload } = screenState;
	const onClick = () => toggleConflict( screenState );

	if ( status === 'reloading' ) {
		return { note: __( 'Reloading this page…', __i18n_text_domain__ ) };
	}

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
			action: {
				name: 'use_agent_change',
				label: __( 'Use agent’s change', __i18n_text_domain__ ),
				onClick,
			},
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
			action: {
				name: 'restore_edit',
				label: __( 'Restore my edit', __i18n_text_domain__ ),
				onClick,
			},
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

	if ( status === 'gone' ) {
		return { note: __( 'This page is no longer available.', __i18n_text_domain__ ) };
	}

	return {
		note: hasUnsavedEdits
			? __(
					'This page may be out of date. Reloading will discard your unsaved edits.',
					__i18n_text_domain__
				)
			: __( 'This page may be out of date.', __i18n_text_domain__ ),
		action: {
			name: 'reload_page',
			label: __( 'Reload page', __i18n_text_domain__ ),
			onClick: reload,
		},
	};
}

function ChangeItem( {
	change,
	isLast,
	screenState,
	recordClick,
}: {
	change: SavedChange;
	isLast: boolean;
	/** Where the open screen stands, for the last change to say. */
	screenState: ScreenState | null;
	recordClick: ( action: CardAction ) => void;
} ) {
	const { note, action } = screenState ? getScreenMessage( screenState ) : {};

	return (
		<li className="agents-manager-saved-changes__item">
			{ screenState?.status === 'reloading' ? (
				<span
					className="agents-manager-saved-changes__icon agents-manager-saved-changes__spinner"
					aria-hidden="true"
				/>
			) : (
				<Icon className="agents-manager-saved-changes__icon" icon={ check } />
			) }
			<span className="agents-manager-saved-changes__text">
				<span className="agents-manager-saved-changes__summary">{ change.summary }</span>
				{ /* There before its note, as a live region announces only what changes in it. */ }
				{ isLast && (
					<span className="agents-manager-saved-changes__note" role="status">
						{ note }
					</span>
				) }
				<span className="agents-manager-saved-changes__actions">
					{ action && (
						<button
							type="button"
							className="agents-manager-saved-changes__action"
							onClick={ () => {
								recordClick( action.name );
								action.onClick();
							} }
						>
							{ action.label }
						</button>
					) }
					{ change.links?.map( ( link ) => {
						const href = getOtherPageUrl( link.url );

						return href ? (
							<a
								key={ link.label }
								className="agents-manager-saved-changes__action"
								href={ href }
								onClick={ () => recordClick( 'open_link' ) }
							>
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
 * turn, each change with its links. On a wp-admin screen, the last change also says that the screen is
 * reloading, or where it stands if it couldn't (`utils/wp-admin-screen-sync.ts`).
 */
export default function SavedChanges( { changes = [], surfaceId }: Props ) {
	const screenState = useSyncExternalStore( subscribeToScreenStates, () =>
		getScreenState( surfaceId )
	);
	// A reload is worth offering only where the change may show.
	const isUnrelated =
		screenState?.status === 'stale' &&
		! changes.some( ( { links = [] } ) => mayShowOnCurrentPage( links.map( ( { url } ) => url ) ) );
	const recordClick = ( action: CardAction ) =>
		recordAgentsManagerTracksEvent( 'calypso_agents_manager_saved_changes_clicked', {
			surface_id: surfaceId,
			card_action: action,
		} );

	return (
		<div className="agents-manager-saved-changes">
			<ul
				className="agents-manager-saved-changes__list"
				aria-label={ __( 'Saved to your site', __i18n_text_domain__ ) }
			>
				{ changes.map( ( change, index ) => {
					const isLast = index === changes.length - 1;

					return (
						<ChangeItem
							key={ index }
							change={ change }
							isLast={ isLast }
							screenState={ isLast && ! isUnrelated ? screenState : null }
							recordClick={ recordClick }
						/>
					);
				} ) }
			</ul>
		</div>
	);
}
