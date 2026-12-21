import { HostingFeatures } from '@automattic/api-core';
import { hasHostingFeature } from '../../utils/site-features';
import { isSimple } from '../../utils/site-types';
import type { Site } from '@automattic/api-core';

export function canViewPHPVersion( site: Site ) {
	return (
		hasHostingFeature( site, HostingFeatures.PHP ) ||
		( isSimple( site ) && !! site.capabilities?.manage_options && !! site.options?.php_version )
	);
}
