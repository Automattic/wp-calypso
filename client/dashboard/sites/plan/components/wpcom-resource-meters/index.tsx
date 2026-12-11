import { __experimentalVStack as VStack } from '@wordpress/components';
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
				<VStack spacing={ 4 }>
					{ hasFeatures && <PurchaseFeatureItems features={ features } /> }
					{ hasFeatures && showStorage && <hr className="purchase-settings__divider" /> }
					{ showStorage && site && (
						<>
							<SiteStorageStat site={ site } />
							<SiteBandwidthStat site={ site } />
						</>
					) }
				</VStack>
			</CardBody>
		</Card>
	);
}
