import { DotcomFeatures } from '@automattic/api-core';
import { hasPlanFeature } from '../../utils/site-features';
import type { Site } from '@automattic/api-core';

export function canViewHundredYearPlanSettings( site: Site ) {
	return (
		hasPlanFeature( site, DotcomFeatures.LEGACY_CONTACT ) ||
		hasPlanFeature( site, DotcomFeatures.LOCKED_MODE )
	);
}
