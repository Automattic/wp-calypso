import { isDashboardBackport } from './is-dashboard-backport';
import { isSelfHostedJetpackConnected, isP2 } from './site-types';
import type { Site } from '@automattic/api-core';

/**
 * Thrown when the user belongs to a site they can’t manage here, e.g. as an Editor, or on a P2.
 */
export class SitePermissionError extends Error {
	constructor() {
		super( 'The current user can’t manage this site.' );
		this.name = 'SitePermissionError';
	}
}

export function canManageSite( site: Site ) {
	// Edge case: slug can be missing when the current user does not have
	// permission to manage the site.
	if ( ! site.slug ) {
		return false;
	}

	if ( site.is_deleted || ! site.capabilities?.manage_options ) {
		return false;
	}

	// Unsupported site types
	if ( isP2( site ) || site.is_vip ) {
		return false;
	}

	// Self-hosted Jetpack-connected sites are not supported in the dashboard backport.
	if ( isSelfHostedJetpackConnected( site ) ) {
		return ! isDashboardBackport();
	}

	return true;
}

/**
 * Whether the user belongs to the site. The API leaves `capabilities` out of the site for
 * anyone who isn't a member.
 */
export function isSiteMember( site: Site ) {
	return !! site.capabilities && ! site.is_deleted;
}
