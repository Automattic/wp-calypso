import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { seen } from '@wordpress/icons';
import { useState } from 'react';
import AsyncLoad from 'calypso/components/async-load';
import {
	getSupportedQuestions,
	StarterQuestions,
} from 'calypso/site-starters/components/starter-questions';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';

import './style.scss';

const loadStarterPreviewModal = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-starter-preview-modal" */ 'calypso/site-starters/components/starter-preview-modal'
	).then( ( { StarterPreviewModal } ) => ( { default: StarterPreviewModal } ) );

type StarterActionsProps = {
	previewUrl: string;
	title: string;
	questions: SiteStarterQuestion[];
};

/**
 * The calls to action. "Use this starter" will join the live preview here, and use the answers.
 */
export function StarterActions( { previewUrl, title, questions }: StarterActionsProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isPreviewOpen, setIsPreviewOpen ] = useState( false );
	const [ answers, setAnswers ] = useState< StarterAnswers >( {} );

	if ( ! previewUrl && ! getSupportedQuestions( questions ).length ) {
		return null;
	}

	return (
		<div className="site-starter-actions">
			{ previewUrl && (
				<div className="site-starter-actions__preview">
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
			) }
			<StarterQuestions
				questions={ questions }
				answers={ answers }
				onChange={ ( id, value ) => setAnswers( ( current ) => ( { ...current, [ id ]: value } ) ) }
			/>
		</div>
	);
}
