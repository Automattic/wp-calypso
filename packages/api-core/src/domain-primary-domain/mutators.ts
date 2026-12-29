import { ATOMIC_PRIMARY_DOMAIN_CHANGE_FAILED } from '../site-domains/mutators';
import { wpcom } from '../wpcom-fetcher';
import type { WwwPrimaryDomainResponse } from './types';

export function setWwwPrimaryDomain(
	domain: string,
	enabled: boolean
): Promise< WwwPrimaryDomainResponse > {
	return wpcom.req.post( {
		path: `/domains/www-primary/${ encodeURIComponent( domain ) }`,
		apiNamespace: 'wpcom/v2',
		body: { enabled },
	} );
}

/**
 * WP Cloud refused the change on an Atomic site. The server tries to restore the previous
 * primary domain, but that can fail too, so callers should re-fetch the site's domains.
 */
export function isAtomicPrimaryDomainChangeFailed( error: unknown ): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		( error as { error?: unknown } ).error === ATOMIC_PRIMARY_DOMAIN_CHANGE_FAILED
	);
}

export async function setPrimaryDomain( siteId: number, domain: string ): Promise< void > {
	await wpcom.req.post( `/sites/${ siteId }/domains/primary`, { domain } );
}
