import { useNavigate } from '@tanstack/react-router';
import {
	getFeatureDescription,
	getFeatureName,
	NEW_REPORT_ACTION,
} from '../../../agency/amplify/constants';
import AmplifyContent from '../../../agency/amplify/content';
import AmplifyHeaderActions from '../../../agency/amplify/header-actions';
import { AmplifyApprovalNotice } from '../../../agency/amplify/usage-meter';
import { useAmplifyPage } from '../../../agency/amplify/use-amplify-page';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { prospectReportsRoute } from './route';
import type { AmplifyNewReportRequest, AmplifyTiersLink } from '../../../agency/amplify/types';

import './style.scss';

export default function ProspectReportsScreen() {
	const page = useAmplifyPage();
	const navigate = useNavigate();
	const tiersLink: AmplifyTiersLink = {
		onNavigate: ( path ) => navigate( { to: path as '/tiers' } ),
	};
	const { action } = prospectReportsRoute.useSearch();
	const newReportRequest: AmplifyNewReportRequest = {
		isRequested: action === NEW_REPORT_ACTION,
		onClear: () =>
			navigate( { to: '/prospect-reports', search: { action: undefined }, replace: true } ),
	};

	return (
		<PageLayout
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'amplify-approval',
							isEligible: page.usageStatus === 'pending' || page.usageStatus === 'rejected',
							notice: (
								<AmplifyApprovalNotice agencyId={ page.agencyId } status={ page.usageStatus } />
							),
						},
					] }
				/>
			}
			header={
				<PageHeader
					title={ getFeatureName() }
					description={ getFeatureDescription() }
					actions={
						<AmplifyHeaderActions
							page={ page }
							tiersLink={ tiersLink }
							newReportRequest={ newReportRequest }
						/>
					}
				/>
			}
		>
			<AmplifyContent page={ page } tiersLink={ tiersLink } />
		</PageLayout>
	);
}
