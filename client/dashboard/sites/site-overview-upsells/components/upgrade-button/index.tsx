import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import { getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import type { SiteOverviewUpsellsVariation } from '../../utils/experiments';
import type { Site } from '@automattic/api-core';

const UPSELL_ID = 'site-overview-header-upgrade';

/**
 * The page header's main button in the `upgrade_button` variation, next to WP Admin.
 */
export default function UpgradeButton( {
	site,
	variation,
}: {
	site: Site;
	variation: SiteOverviewUpsellsVariation< 'upgradeButton' >;
} ) {
	return (
		<UpsellCTAButton
			__next40pxDefaultSize
			size="default"
			variant="primary"
			href={ addQueryArgs( getSitePlanUpgradeUrl( site ), { ref: UPSELL_ID } ) }
			upsellId={ UPSELL_ID }
			upsellFeatureId="plan"
			tracksProperties={ { variation } }
			text={ __( 'Upgrade' ) }
		/>
	);
}
