import { useNavigate } from '@tanstack/react-router';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import AmplifyHeaderActions from '../../../agency/prospect-reports/components/header-actions';
import AmplifyContent from '../../../agency/prospect-reports/components/prospect-reports-content';
import { AmplifyApprovalNotice } from '../../../agency/prospect-reports/components/usage-meter';
import {
	getFeatureDescription,
	getFeatureName,
	NEW_REPORT_ACTION,
} from '../../../agency/prospect-reports/constants';
import { useAmplifyPage } from '../../../agency/prospect-reports/hooks/use-amplify-page';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { prospectReportsRoute } from './route';
import type {
	AmplifyNewReportRequest,
	AmplifyTiersLink,
} from '../../../agency/prospect-reports/types';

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
