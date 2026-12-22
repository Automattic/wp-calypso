import { useSyncExternalStore } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import {
	getPendingReload,
	subscribeToPendingReload,
	type PendingReload,
} from '../../utils/wp-admin-stale-screen';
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
	/** The surface the card sits on, which the screen's reload offer is keyed by. */
	surfaceId?: string;
}

/**
 * Whether the URL is the page the user has open. That page's own URL may carry more, such as
 * `settings-updated` after a save.
 */
function isCurrentPage( url: URL ): boolean {
	const current = new URL( window.location.href );

	return (
		url.pathname === current.pathname &&
		Array.from( url.searchParams ).every(
			( [ name, value ] ) => current.searchParams.get( name ) === value
		)
	);
}

/**
 * A link's URL when it leads to another page of this site, or `undefined`. Links come from the
 * backend and name the site's own screens and posts, so anything else isn't made a link.
 * @param url The link's URL.
 * @returns The URL to link to.
 */
function getLinkUrl( url: string ): string | undefined {
	try {
		const parsed = new URL( url, window.location.origin );

		return parsed.origin === window.location.origin && ! isCurrentPage( parsed )
			? parsed.href
			: undefined;
	} catch {
		return undefined;
	}
}

/**
 * What to tell the user about the screen they have open, which was loaded before the change.
 * @param offer Where the screen stands.
 * @returns The note.
 */
function getScreenNote( offer: PendingReload ): string {
	const { fields, hasUnsavedEdits } = offer;

	if ( fields === 'conflict' ) {
		return __(
			'You edited a field the agent also changed. Saving this page replaces the agent’s change.',
			__i18n_text_domain__
		);
	}

	if ( fields === 'refreshed' ) {
		return __(
			'This page’s fields now show the change. Your unsaved edits are still here.',
			__i18n_text_domain__
		);
	}

	return hasUnsavedEdits
		? __(
				'This page may not show the change yet. Reloading discards your unsaved edits.',
				__i18n_text_domain__
			)
		: __( 'This page may not show the change yet.', __i18n_text_domain__ );
}

/**
 * The `AgentsManagerSavedChanges` surface component: lists what the agent saved from the backend in
 * a turn, one line per change with its links, marked with the editor's "Updated" check
 * (`components/resolved-edit-action.tsx`). On a wp-admin screen that can't show the change yet
 * without losing something of the user's (`utils/wp-admin-stale-screen.ts`), the
 * card says where that screen stands: its fields took the change in place, or it doesn't show the
 * change yet, and then the last change's links end with a reload.
 */
export default function SavedChanges( { changes = [], surfaceId }: Props ) {
	const reloadOffer = useSyncExternalStore( subscribeToPendingReload, () =>
		getPendingReload( surfaceId )
	);

	return (
		<div className="agents-manager-saved-changes">
			<ul
				className="agents-manager-saved-changes__list"
				aria-label={ __( 'Saved to your site', __i18n_text_domain__ ) }
			>
				{ changes.map( ( change, index ) => (
					<li key={ index } className="agents-manager-saved-changes__item">
						<Icon className="agents-manager-saved-changes__icon" icon={ check } size={ 18 } />
						<span className="agents-manager-saved-changes__text">
							<span className="agents-manager-saved-changes__summary">{ change.summary }</span>
							<span className="agents-manager-saved-changes__links">
								{ ( change.links ?? [] ).map( ( link ) => {
									const href = getLinkUrl( link.url );

									return href ? (
										<a
											key={ link.label }
											className="agents-manager-saved-changes__link"
											href={ href }
										>
											{ link.label }
										</a>
									) : null;
								} ) }
								{ reloadOffer?.fields === 'stale' && index === changes.length - 1 && (
									<button
										type="button"
										className="agents-manager-saved-changes__link"
										onClick={ reloadOffer.reload }
									>
										{ __( 'Reload page', __i18n_text_domain__ ) }
									</button>
								) }
							</span>
							{ reloadOffer && index === changes.length - 1 && (
								<span className="agents-manager-saved-changes__note" role="status">
									{ getScreenNote( reloadOffer ) }
								</span>
							) }
						</span>
					</li>
				) ) }
			</ul>
		</div>
	);
}
