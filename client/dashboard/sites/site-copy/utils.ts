import type { Site } from '@automattic/api-core';

/**
 * Whether the site may hold a finished copy, which is when its Atomic transfer is worth fetching.
 * A copy ends with the site on Atomic, so a copy that never started doesn't qualify.
 */
export function mayBeCopiedSite( site: Site ) {
	return site.options?.site_creation_flow === 'copy-site' && Boolean( site.is_wpcom_atomic );
}
