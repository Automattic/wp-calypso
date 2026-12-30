import { wpcom } from '../wpcom-fetcher';

// Install and activate a plugin by slug via the WordPress Core (wp/v2) endpoint.
export async function installSiteCorePlugin( siteId: number, slug: string ): Promise< void > {
	return wpcom.req.post( {
		apiNamespace: 'wp/v2',
		path: `/sites/${ siteId }/plugins`,
		body: {
			slug,
			status: 'active',
		},
	} );
}

// Activate a plugin via the WordPress Core (wp/v2) endpoint. `plugin` is the plugin file path
// (e.g. "woocommerce/woocommerce") and is intentionally not URL-encoded to match the endpoint.
export async function activateSiteCorePlugin( siteId: number, plugin: string ): Promise< void > {
	return wpcom.req.post( {
		apiNamespace: 'wp/v2',
		path: `/sites/${ siteId }/plugins/${ plugin }`,
		body: {
			status: 'active',
		},
	} );
}
