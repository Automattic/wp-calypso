import { Stack } from '@wordpress/ui';
import PurchaseFeatureItems from '../../../../billing/purchase/components/purchase-feature-items';
import { Card, CardBody } from '../../../../components/card';
import { isDotcomPlan } from '../../../../utils/purchase';
import SiteStorageStat from '../../../storage/components/site-storage-stat';
import SiteBandwidthStat from '../plan-card/site-bandwidth-stat';
import type { CancellationFeature, Purchase, Site } from '@automattic/api-core';

import './style.scss';

export function WPComResourceMeters( {
	purchase,
	site,
	features,
}: {
	purchase: Purchase;
	site?: Site;
	features: CancellationFeature[] | null;
} ) {
	const showStorage = isDotcomPlan( purchase ) && Boolean( site );
	const hasFeatures = features && features.length > 0;

	if ( ! showStorage && ! hasFeatures ) {
		return null;
	}

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					{ hasFeatures && <PurchaseFeatureItems features={ features } /> }
					{ hasFeatures && showStorage && <hr className="purchase-settings__divider" /> }
					{ showStorage && site && (
						<>
							<SiteStorageStat site={ site } />
							<SiteBandwidthStat key={ site.ID } site={ site } />
						</>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
