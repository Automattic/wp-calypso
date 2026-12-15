import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { seen } from '@wordpress/icons';
import { useState } from 'react';
import AsyncLoad from 'calypso/components/async-load';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';

import './style.scss';

const loadStarterPreviewModal = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-starter-preview-modal" */ 'calypso/site-starters/components/starter-preview-modal'
	).then( ( { StarterPreviewModal } ) => ( { default: StarterPreviewModal } ) );

type StarterActionsProps = {
	previewUrl: string;
	title: string;
};

/**
 * The calls to action. "Use this starter" will join the live preview here.
 */
export function StarterActions( { previewUrl, title }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isPreviewOpen, setIsPreviewOpen ] = useState( false );

	if ( ! previewUrl ) {
		return null;
	}

	return (
		<div className="site-starter-actions">
			<Button
				__next40pxDefaultSize
				className="site-starter-actions__button"
				variant="primary"
				icon={ seen }
				iconPosition="right"
				onClick={ () => {
					recordSiteStartersEvent( 'calypso_site_starters_preview_click' );
					setIsPreviewOpen( true );
				} }
			>
				{ __( 'Live preview' ) }
			</Button>
			<p className="site-starter-actions__note">
				{ __( 'Browse the starter as a real WordPress.com site.' ) }
			</p>
			{ isPreviewOpen && (
				<AsyncLoad
					require={ loadStarterPreviewModal }
					placeholder={ null }
					previewUrl={ previewUrl }
					title={ title }
					onClose={ () => setIsPreviewOpen( false ) }
				/>
			) }
		</div>
	);
}
