import { DomainSubtype } from '@automattic/api-core';
import { domainForwardingQuery, siteByIdQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { isPrimaryDomainCandidate } from '../../../utils/domain';
import { canManageSite } from '../../../utils/site-permissions';
import { getSiteDisplayUrl } from '../../../utils/site-url';
import type { Domain, Site } from '@automattic/api-core';

const siteAddressTypes: DomainSubtype[] = [
	DomainSubtype.DOMAIN_REGISTRATION,
	DomainSubtype.DOMAIN_CONNECTION,
];

export type SiteAddressRedirect =
	| { type: 'primary'; site: Site }
	| {
			type: 'redirect' | 'forward';
			site: Site;
			// The host that visitors to the domain are sent to.
			destination: string;
			// True when the destination is the site's free address, e.g. example.wordpress.com.
			isDefaultAddressPrimary: boolean;
	  };

function getHost( url?: string ) {
	return url?.replace( /^https?:\/\//, '' ).replace( /\/$/, '' );
}

/**
 * Where visitors who type this domain end up: the domain is the primary site address, it
 * redirects to the primary site address, or a forward of the whole domain sends them elsewhere.
 * Returns null when the domain overview has nothing to say about it.
 */
export function useSiteAddressRedirect( domain: Domain ): SiteAddressRedirect | null {
	const canBeSiteAddress =
		! domain.is_domain_only_site && siteAddressTypes.includes( domain.subtype.id );
	const { data: site } = useQuery( {
		...siteByIdQuery( domain.blog_id ),
		enabled: canBeSiteAddress,
	} );
	const { data: forwards } = useQuery( {
		...domainForwardingQuery( domain.domain ),
		enabled: canBeSiteAddress && ! domain.primary_domain,
	} );

	if ( ! canBeSiteAddress || ! site || ! canManageSite( site ) ) {
		return null;
	}

	if ( domain.primary_domain ) {
		return { type: 'primary', site };
	}

	// A Site Redirect blocks primary domain changes, so the user cannot fix the redirect here.
	if ( site.options?.is_redirect ) {
		return null;
	}

	// An ineligible domain cannot become primary, so the user cannot fix the redirect here.
	if ( ! isPrimaryDomainCandidate( domain ) ) {
		return null;
	}

	// A domain that does not point to WordPress.com does not redirect to the site address.
	if ( ! domain.points_to_wpcom ) {
		return null;
	}

	const siteAddress = getSiteDisplayUrl( site );
	const isDefaultAddressPrimary =
		!! site.options?.unmapped_url && getHost( site.options.unmapped_url ) === siteAddress;

	// A forward of the whole domain takes priority over the redirect to the site address.
	const rootForward = forwards?.find(
		( forward ) => ! forward.subdomain && ! forward.source_path && forward.is_active !== false
	);
	if ( rootForward ) {
		return {
			type: 'forward',
			site,
			destination: rootForward.target_host,
			isDefaultAddressPrimary,
		};
	}

	return { type: 'redirect', site, destination: siteAddress, isDefaultAddressPrimary };
}
