import { addQueryArgs } from '@wordpress/url';
import type { LaunchParams } from './destination';

function getHost( url: string | null | undefined ) {
	try {
		return url ? new URL( url ).host : null;
	} catch {
		return null;
	}
}

/**
 * The launched site's wp-admin Dashboard, which opens the launch celebration when asked to.
 */
export function getLaunchDashboardUrl(
	{ siteSlug, siteUrl }: Pick< LaunchParams, 'siteSlug' | 'siteUrl' >,
	{ celebrate = true }: { celebrate?: boolean } = {}
): string {
	const url = `https://${ getHost( siteUrl ) ?? siteSlug }/wp-admin/`;

	return celebrate ? addQueryArgs( url, { 'celebrate-launch': 'true' } ) : url;
}
