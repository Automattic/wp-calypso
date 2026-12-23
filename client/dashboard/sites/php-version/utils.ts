import { HostingFeatures } from '@automattic/api-core';
import { hasHostingFeature } from '../../utils/site-features';
import type { Site } from '@automattic/api-core';

export function canViewPHPVersion( site: Site ) {
	return hasHostingFeature( site, HostingFeatures.PHP ) || !! site.options?.php_version;
}
