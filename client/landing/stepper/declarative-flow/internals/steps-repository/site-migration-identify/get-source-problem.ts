import { hasFileImporter } from '../import/helper';
import type { UrlData } from 'calypso/blocks/import/types';
import type { ManualPlatform } from 'calypso/landing/stepper/declarative-flow/migration/static-import';

/**
 * We couldn't load the site at all, it's up but refused us (a firewall, a bot check, a password), or
 * the domain has no site.
 */
export type SourceProblem = 'unreachable' | 'blocked' | 'parked';

/**
 * Why the URL analyzer couldn't load the source. The health is from our own fetch of the homepage,
 * not from how the migration will reach the site, and a site we know is WordPress can still be
 * migrated when its homepage is a 404. A static copy needs that homepage.
 */
export const getSourceProblem = (
	siteInfo: UrlData | undefined,
	error: unknown,
	manualPlatform?: ManualPlatform
): SourceProblem | undefined => {
	const { code, data } = ( error ?? {} ) as { code?: string; data?: Partial< UrlData > };
	const health = error ? data?.site_health : siteInfo?.site_health;
	const problem = health === 'blocked' || health === 'auth_required' ? 'blocked' : 'unreachable';
	const isUnhealthy = !! health && health !== 'ok';

	if ( error || ! siteInfo ) {
		return isUnhealthy || code === 'http_request_failed' || code === 'rest_invalid_param'
			? problem
			: undefined;
	}
	const { platform } = siteInfo;
	if ( ( platform as string ) === 'parked' ) {
		return 'parked';
	}
	if ( manualPlatform !== 'static' ) {
		if ( platform === 'wordpress' && health === 'not_found' ) {
			return undefined;
		}
		if ( platform !== 'wordpress' && hasFileImporter( platform ) ) {
			return undefined;
		}
	}
	return isUnhealthy ? problem : undefined;
};
