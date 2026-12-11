import { type DomainAvailability, DomainAvailabilityStatus } from '@automattic/api-core';

/**
 * Whether another account registered the domain with WordPress.com or connected it to a site.
 * The user's own domains come back with `*_same_user` statuses instead.
 */
export const isConnectedToOtherAccount = (
	availability: Pick< DomainAvailability, 'status' > &
		Partial< Pick< DomainAvailability, 'mappable' > >
): boolean =>
	availability.status === DomainAvailabilityStatus.REGISTERED ||
	( availability.status === DomainAvailabilityStatus.MAPPED &&
		availability.mappable === DomainAvailabilityStatus.MAPPED );
