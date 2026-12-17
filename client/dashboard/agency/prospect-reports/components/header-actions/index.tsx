import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import AmplifyLearnMoreModal from '../learn-more-modal';
import AmplifyNewReportModal from '../new-report-modal';
import type { AmplifyPage } from '../../hooks/use-amplify-page';
import type { AmplifyNewReportRequest, AmplifyTiersLink } from '../../types';

/** "Learn more" and "New report" for the page header, with the modals they open. */
export default function AmplifyHeaderActions( {
	page,
	tiersLink,
	newReportRequest,
}: {
	page: AmplifyPage;
	tiersLink?: AmplifyTiersLink;
	newReportRequest?: AmplifyNewReportRequest;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const [ isNewReportOpen, setIsNewReportOpen ] = useState(
		newReportRequest?.isRequested ?? false
	);
	const closeNewReport = () => {
		if ( newReportRequest?.isRequested ) {
			newReportRequest.onClear();
		}
		setIsNewReportOpen( false );
	};
	const [ isLearnMoreOpen, setIsLearnMoreOpen ] = useState( false );

	// With no reports yet, the page body already shows the URL form.
	useEffect( () => {
		if ( page.state === 'empty' && isNewReportOpen ) {
			closeNewReport();
		}
	} );

	if ( page.state === 'empty' || page.state === 'loading' ) {
		return null;
	}

	const newReportButton = (
		<Button
			__next40pxDefaultSize
			variant="primary"
			onClick={ () => {
				recordTracksEvent( 'calypso_a4a_amplify_new_report_click' );
				setIsNewReportOpen( true );
			} }
			disabled={ ! page.canScan }
			accessibleWhenDisabled
		>
			{ __( 'New report' ) }
		</Button>
	);

	return (
		<Stack gap="sm" align="center" justify="center">
			{ page.state === 'reports' && (
				<Button
					__next40pxDefaultSize
					variant="tertiary"
					onClick={ () => {
						recordTracksEvent( 'calypso_a4a_amplify_learn_more_click' );
						setIsLearnMoreOpen( true );
					} }
				>
					{ __( 'Learn more' ) }
				</Button>
			) }
			{ newReportButton }
			{ isNewReportOpen && page.state === 'reports' && (
				<AmplifyNewReportModal
					agencyId={ page.agencyId }
					canScan={ page.canScan }
					usage={ page.usage }
					usageStatus={ page.usageStatus }
					tierId={ page.tierId }
					tiersLink={ tiersLink }
					onUsageError={ page.handleUsageError }
					onClose={ closeNewReport }
					onCreated={ closeNewReport }
				/>
			) }
			{ isLearnMoreOpen && <AmplifyLearnMoreModal onClose={ () => setIsLearnMoreOpen( false ) } /> }
		</Stack>
	);
}
