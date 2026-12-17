/**
 * The wordpress.org slug the install page may install itself if the transfer drops the plugin, or
 * null when it must not:
 * - a zip upload has no source to install from;
 * - a marketplace product with a software_slug ships from the marketplace, not wordpress.org, and its
 *   org_slug can name a different plugin (its free edition);
 * - until the marketplace lookup settles, it isn't known which kind of product the route slug names.
 */
export function getReinstallSlug( {
	isPluginUploadFlow,
	pluginSlug,
	marketplacePlugin,
	isWporgPlugin,
}: {
	isPluginUploadFlow: boolean;
	pluginSlug: string;
	marketplacePlugin: { software_slug?: string; org_slug?: string } | undefined;
	/** The marketplace lookup 404'd, so the route slug is a wordpress.org plugin. */
	isWporgPlugin: boolean;
} ): string | null {
	if ( isPluginUploadFlow ) {
		return null;
	}
	if ( marketplacePlugin ) {
		return marketplacePlugin.software_slug ? null : marketplacePlugin.org_slug || null;
	}
	return isWporgPlugin ? pluginSlug || null : null;
}
