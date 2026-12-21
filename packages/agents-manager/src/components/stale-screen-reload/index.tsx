import { Button } from '@wordpress/components';
import { useSyncExternalStore } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { getPendingReload, subscribeToPendingReload } from '../../utils/wp-admin-stale-screen';
import './style.scss';

interface Props {
	/** The surface this sits under: only the card that listed the change offers the reload. */
	surfaceId: string;
}

/**
 * Offers to reload the wp-admin screen, under the card that lists the changes the agent saved,
 * when reloading by itself would have discarded something of the user's
 * (`utils/wp-admin-stale-screen.ts`). Renders nothing otherwise, and on every other surface.
 */
export function StaleScreenReload( { surfaceId }: Props ) {
	const pendingReload = useSyncExternalStore( subscribeToPendingReload, getPendingReload );

	if ( pendingReload?.surfaceId !== surfaceId ) {
		return null;
	}

	return (
		<div className="agents-manager-stale-screen-reload" role="status">
			<p className="agents-manager-stale-screen-reload__text">
				{ pendingReload.hasUnsavedEdits
					? __(
							'This screen has unsaved changes and doesn’t show this yet. Reloading discards them.',
							__i18n_text_domain__
						)
					: __( 'This screen doesn’t show this yet.', __i18n_text_domain__ ) }
			</p>
			<Button variant="secondary" size="compact" onClick={ pendingReload.reload }>
				{ __( 'Reload', __i18n_text_domain__ ) }
			</Button>
		</div>
	);
}
