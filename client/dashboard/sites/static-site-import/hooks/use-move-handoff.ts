import { staticSiteImportHandoffMutation } from '@automattic/api-queries';
import { useLocale } from '@automattic/i18n-utils';
import { useMutation } from '@tanstack/react-query';
import { getHandoffErrorCode } from '../utils';
import type { StaticSiteImportSearch } from '../types';
import type { Site } from '@automattic/api-core';

/**
 * The errors wpcom returns when it refused the handoff. Our team already knows and will email the
 * customer, so asking them to try again would only be refused again.
 */
const HANDOFF_REFUSED_CODES = [ 'migration_request_not_submitted', 'too_many_requests' ];

/**
 * Hands the move to our migrations team: files a ticket for the Non-WP Migrations queue, which
 * emails the customer to finish the move.
 * @param site      The site the move landed on.
 * @param search    The move's search params.
 * @param onSuccess Runs once our team has the move.
 */
export function useMoveHandoff(
	site: Site,
	search: StaticSiteImportSearch,
	onSuccess?: () => void
) {
	const locale = useLocale();
	const handoff = useMutation( { ...staticSiteImportHandoffMutation(), onSuccess } );
	const requestHandoff = () =>
		handoff.mutate( {
			blogUrl: site.slug,
			fromUrl: search.from ?? '',
			locale,
			importSessionId: search.importSessionId,
		} );
	// Offer the handoff only while it can still reach our team.
	const canRequestHandoff =
		! handoff.isSuccess &&
		! HANDOFF_REFUSED_CODES.includes( getHandoffErrorCode( handoff.error ) ?? '' );
	return { handoff, requestHandoff, canRequestHandoff };
}
