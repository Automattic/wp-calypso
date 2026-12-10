import { formatNumber } from '@automattic/number-formatters';
import { Button, Modal } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { useTimeSince } from '../../../../components/time-since';
import { useScanState } from '../../hooks/use-scan-state';
import { ActiveThreatsDataViews } from '../active-threats-dataviews';
import { BulkFixThreatsModal } from '../bulk-fix-threats-modal';
import { ScanHistoryDataViews } from '../scan-history-dataviews';
import { ScanNotices } from './scan-notices';
import { ScanNowButton } from './scan-now-button';
import { ScanStatus } from './scan-status';
import type { Site } from '@automattic/api-core';

import './style.scss';

export function ScanContent( {
	site,
	scanTab,
	timezoneString,
	gmtOffset,
	notices,
}: {
	site: Site;
	scanTab: 'active' | 'history';
	timezoneString?: string;
	gmtOffset?: number;
	notices?: React.ReactNode;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const [ showBulkFixModal, setShowBulkFixModal ] = useState( false );

	const scanState = useScanState( site.ID );
	const { scan, status } = scanState;
	const isScanInProgress = status === 'enqueued' || status === 'running';
	const fixableThreatsCount = scan?.threats?.filter( ( threat ) => threat.fixable ).length || 0;
	const lastScanTime = scan?.most_recent?.timestamp;
	const lastScanRelativeTime = useTimeSince( lastScanTime || '' );
	const threatCount = scan?.threats?.length || 0;

	const showScanNotices = status === 'error' || status === 'success';

	const getPageDescription = () => {
		if ( lastScanTime && lastScanRelativeTime ) {
			return sprintf(
				/* translators: %s: relative time since last scan */
				__( 'Latest scan ran %s.' ),
				lastScanRelativeTime
			);
		}

		return null;
	};

	const renderActiveTab = () => {
		if ( isScanInProgress ) {
			return (
				<Card>
					<CardBody>
						<PerformanceTrackerStop />
						<ScanStatus scanState={ scanState } />
					</CardBody>
				</Card>
			);
		}
		return (
			<ActiveThreatsDataViews
				site={ site }
				timezoneString={ timezoneString }
				gmtOffset={ gmtOffset }
			/>
		);
	};

	return (
		<>
			<PageLayout
				header={
					<PageHeader
						description={ getPageDescription() }
						actions={
							<ButtonStack>
								<ScanNowButton site={ site } scanState={ scanState } />
								{ fixableThreatsCount > 0 && (
									<Button
										variant="primary"
										disabled={ isScanInProgress }
										onClick={ () => {
											recordTracksEvent( 'calypso_dashboard_scan_fix_threats_cta_click', {
												threat_count: fixableThreatsCount,
											} );
											setShowBulkFixModal( true );
										} }
									>
										{ sprintf(
											/* translators: %(threatsCount)s: formatted number of threats */
											_n(
												'Auto-fix %(threatsCount)s threat',
												'Auto-fix %(threatsCount)s threats',
												fixableThreatsCount
											),
											{
												threatsCount: formatNumber( fixableThreatsCount ),
											}
										) }
									</Button>
								) }
							</ButtonStack>
						}
					/>
				}
				notices={
					<>
						{ /* Action feedback, not an on-load banner: rendered outside the arbiter. */ }
						{ showScanNotices && <ScanNotices status={ status } threatCount={ threatCount } /> }
						{ notices }
					</>
				}
			>
				{ /* Each tab draws its own card, so an empty list can swap it for the full-page empty state. */ }
				{ scanTab === 'active' && renderActiveTab() }
				{ scanTab === 'history' && (
					<ScanHistoryDataViews
						site={ site }
						timezoneString={ timezoneString }
						gmtOffset={ gmtOffset }
					/>
				) }
			</PageLayout>
			{ showBulkFixModal && (
				<Modal
					title={ __( 'Auto-fix threats' ) }
					onRequestClose={ () => setShowBulkFixModal( false ) }
					size="medium"
				>
					<BulkFixThreatsModal
						items={ scan?.threats?.filter( ( threat ) => threat.fixable ) || [] }
						closeModal={ () => setShowBulkFixModal( false ) }
						site={ site }
					/>
				</Modal>
			) }
		</>
	);
}
