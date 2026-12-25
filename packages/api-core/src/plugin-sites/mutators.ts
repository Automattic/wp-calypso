import { wpcom } from '../wpcom-fetcher';
import type { SitePlugin } from '../site-plugins/types';

/**
 * Install a plugin on the given site via the public WordPress.com API.
 *
 * This maps to:
 *   https://public-api.wordpress.com/rest/v1.1/sites/:site/plugins/install?http_envelope=1
 *
 * The `site` must be provided by the caller and is passed through to the
 * underlying REST endpoint. The plugin `slug` is supplied by the caller
 * and sent in the request body.
 */
export function installPlugin( siteId: number, slug: string ): Promise< unknown > {
	return wpcom.req.post(
		{
			path: `/sites/${ encodeURIComponent( String( siteId ) ) }/plugins/install`,
			apiVersion: '1.1',
		},
		{
			slug,
		}
	);
}

// Activate a plugin on a site
export async function activateSitePlugin(
	siteId: number,
	pluginId: string
): Promise< SitePlugin > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }`,
			apiVersion: '1.2',
		},
		{ active: true }
	);
}

// Deactivate a plugin on a site
export async function deactivateSitePlugin(
	siteId: number,
	pluginId: string
): Promise< SitePlugin > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }`,
			apiVersion: '1.2',
		},
		{ active: false }
	);
}

// Update a plugin on a site
export async function updateSitePlugin( siteId: number, pluginId: string ): Promise< SitePlugin > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }/update`,
		apiVersion: '1.2',
	} );
}

// Enable autoupdates for a plugin
export async function enableSitePluginAutoupdate(
	siteId: number,
	pluginId: string
): Promise< SitePlugin > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }`,
			apiVersion: '1.2',
		},
		{ autoupdate: true }
	);
}

// Disable autoupdates for a plugin
export async function disableSitePluginAutoupdate(
	siteId: number,
	pluginId: string
): Promise< SitePlugin > {
	return wpcom.req.post(
		{
			path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }`,
			apiVersion: '1.2',
		},
		{ autoupdate: false }
	);
}

// Install a plugin by slug
export async function installSitePlugin( siteId: number, slug: string ): Promise< SitePlugin > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/plugins/${ encodeURIComponent( slug ) }/install`,
		apiVersion: '1.2',
	} );
}

// Remove a plugin (deletes files)
export async function removeSitePlugin( siteId: number, pluginId: string ): Promise< void > {
	return wpcom.req.post( {
		path: `/sites/${ siteId }/plugins/${ encodeURIComponent( pluginId ) }/delete`,
		apiVersion: '1.2',
		method: 'POST',
	} );
}
