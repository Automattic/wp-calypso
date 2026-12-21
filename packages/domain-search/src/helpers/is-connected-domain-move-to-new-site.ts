import { type DomainAvailability, DomainAvailabilityStatus } from '@automattic/api-core';
import { isDomainMoveInternal } from '@automattic/calypso-products';

/**
 * Whether a domain connected to another of the user's sites can be moved to the site being
 * created. Only offered without a current site, where the move goes to the new site, and in
 * flows that offer moves at all (domain-only flows don't).
 */
export const isConnectedDomainMoveToNewSite = (
	availability: DomainAvailability,
	includeOwnedDomainInSuggestions: boolean,
	hasCurrentSite: boolean
): availability is DomainAvailability & { other_site_domain: string } =>
	includeOwnedDomainInSuggestions &&
	! hasCurrentSite &&
	availability.status === DomainAvailabilityStatus.MAPPED_OTHER_SITE_SAME_USER &&
	!! availability.product_slug &&
	isDomainMoveInternal( { product_slug: availability.product_slug } ) &&
	!! availability.other_site_domain;
