import { __ } from '@wordpress/i18n';
import { check, Icon } from '@wordpress/icons';
import { StaleScreenReload } from '../stale-screen-reload';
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
 * A link's URL when it stays on this site, or `undefined`. Links come from the backend and name
 * the site's own screens and posts, so anything else isn't made a link.
 * @param url The link's URL.
 * @returns The URL to link to.
 */
function getSameOriginUrl( url: string ): string | undefined {
	try {
		const parsed = new URL( url, window.location.origin );

		return parsed.origin === window.location.origin ? parsed.href : undefined;
	} catch {
		return undefined;
	}
}

/**
 * The `AgentsManagerSavedChanges` surface component: lists what the agent saved from the backend in
 * a turn, one line per change with its links, marked with the editor's "Updated" check
 * (`components/resolved-edit-action.tsx`). On a wp-admin screen that can't show the change yet
 * without losing the user's edits, it also offers the reload (`components/stale-screen-reload`).
 */
export default function SavedChanges( { changes = [], surfaceId }: Props ) {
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
									const href = getSameOriginUrl( link.url );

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
							</span>
						</span>
					</li>
				) ) }
			</ul>
			{ surfaceId && <StaleScreenReload surfaceId={ surfaceId } /> }
		</div>
	);
}
