import { activeAgencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import MilestoneFeedbackModal from '../../../../agency/milestone-feedback/components/milestone-feedback-modal';
import { useMilestoneFeedback } from '../../../../agency/milestone-feedback/hooks/use-milestone-feedback';
import PartnerDirectoryDetailsContent, {
	getDetailsDescription,
} from '../../../../agency/partner-directory/components/details-form';
import {
	PARTNER_DIRECTORY_EXPERTISE_ROUTE,
	PARTNER_DIRECTORY_ROUTE,
} from '../../../../agency/partner-directory/paths';
import { useAnalytics } from '../../../../app/analytics';
import Breadcrumbs from '../../../../app/breadcrumbs';
import { useHelpCenter } from '../../../../app/help-center';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import RouterLinkButton from '../../../../components/router-link-button';

export default function PartnerDirectoryDetailsScreen() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { recordTracksEvent } = useAnalytics();
	const navigate = useNavigate();
	const { setShowHelpCenter, setNavigateToRoute } = useHelpCenter();
	const [ isFeedbackOpen, setIsFeedbackOpen ] = useState( false );
	const { shouldAsk } = useMilestoneFeedback( 'partner-directory-details-added' );
	const goToPartnerDirectory = () =>
		navigate( { to: PARTNER_DIRECTORY_ROUTE, ignoreBlocker: true } );

	const openSupportGuide = ( link: string ) => {
		setShowHelpCenter( true );
		setNavigateToRoute( '/post?link=' + encodeURIComponent( link ) );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Agency details' ) }
					description={ getDetailsDescription(
						<RouterLinkButton
							variant="link"
							to={ PARTNER_DIRECTORY_EXPERTISE_ROUTE }
							children={ null }
						/>
					) }
				/>
			}
		>
			{ agency && (
				<PartnerDirectoryDetailsContent
					agency={ agency }
					recordTracksEvent={ recordTracksEvent }
					onSubmitSuccess={ () =>
						shouldAsk ? setIsFeedbackOpen( true ) : goToPartnerDirectory()
					}
					openSupportGuide={ openSupportGuide }
					cancelUrl={ PARTNER_DIRECTORY_ROUTE }
				/>
			) }
			{ isFeedbackOpen && (
				<MilestoneFeedbackModal
					type="partner-directory-details-added"
					onClose={ () => {
						setIsFeedbackOpen( false );
						goToPartnerDirectory();
					} }
				/>
			) }
		</PageLayout>
	);
}
