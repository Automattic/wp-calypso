import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { external } from '@wordpress/icons';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

type StarterActionsProps = {
	previewUrl: string;
};

/**
 * The calls to action. "Use this starter" will join the live preview here.
 */
export function StarterActions( { previewUrl }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	if ( ! previewUrl ) {
		return null;
	}

	return (
		<div className="site-starter-actions">
			<Button
				__next40pxDefaultSize
				className="site-starter-actions__button"
				variant="primary"
				href={ previewUrl }
				target="_blank"
				rel="noopener noreferrer"
				icon={ external }
				iconPosition="right"
				onClick={ () => recordSiteStartersEvent( 'calypso_site_starters_preview_click' ) }
			>
				{ __( 'Live preview' ) }
			</Button>
			<p className="site-starter-actions__note">
				{ __( 'Browse the starter as a real WordPress.com site.' ) }
			</p>
		</div>
	);
}
