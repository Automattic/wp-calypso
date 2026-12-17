import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';
import AmplifyReportCreator from '../report-creator';
import AmplifyReportsList from '../reports';
import ProspectReportsSpacefastBanner from '../spacefast-banner';
import { AmplifyUsageCard } from '../usage-meter';
import type { AmplifyPage } from '../../hooks/use-amplify-page';
import type { AmplifyTiersLink } from '../../types';

import './style.scss';

/** The Prospect reports page body: the first-visit overview, or the reports and their usage. */
export default function AmplifyContent( {
	page,
	tiersLink,
}: {
	page: AmplifyPage;
	tiersLink?: AmplifyTiersLink;
} ) {
	const { agencyId, state, usage, usageStatus, tierId } = page;
	return (
		<Stack direction="column" className="dashboard-amplify-view">
			{ state === 'empty' && (
				<Card>
					<AmplifyReportCreator
						agencyId={ agencyId }
						canScan={ page.canScan }
						usage={ usage }
						usageStatus={ usageStatus }
						tierId={ tierId }
						tiersLink={ tiersLink }
						onUsageError={ page.handleUsageError }
					/>
				</Card>
			) }
			{ state === 'reports' && (
				<Stack direction="column" gap="lg" className="dashboard-amplify-results">
					<AmplifyUsageCard
						agencyId={ agencyId }
						usage={ usage }
						status={ usageStatus }
						tierId={ tierId }
						tiersLink={ tiersLink }
					/>
					<ProspectReportsSpacefastBanner reports={ page.reports } />
					<AmplifyReportsList agencyId={ agencyId } reports={ page.reports } />
				</Stack>
			) }
			{ state === 'loading' && (
				<AmplifyReportsList agencyId={ agencyId } reports={ [] } isLoading />
			) }
			{ state === 'error' && (
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg" align="flex-start" role="alert">
							<Text>{ __( 'Unable to load reports. Please try again.' ) }</Text>
							<Button __next40pxDefaultSize variant="secondary" onClick={ page.refetch }>
								{ __( 'Retry' ) }
							</Button>
						</Stack>
					</CardBody>
				</Card>
			) }
		</Stack>
	);
}
