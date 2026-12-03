import {
	queryClient,
	siteBySlugQuery,
	siteCurrentUserQuery,
	sitePurchasesQuery,
} from '@automattic/api-queries';
import { getCalendarDaysUntil } from '../../utils/datetime';
import { getPlanExpiryNotice, pickSitewideExpiryPurchase } from '../plan-expiry-notice';
import { getAtomicRevivalStep, isDismissalDatedFromRevert } from './get-atomic-revival-step';
import {
	PURCHASES_STALE_TIME,
	REVERT_NOTICE_DAYS,
	parseRevertedAt,
	siteExpiryTransferQuery,
} from './use-site-expiry-notice';
import type { Site } from '@automattic/api-core';

const ignore = () => undefined;

type NoticeSite = Pick< Site, 'ID' | 'slug' | 'is_wpcom_atomic' | 'options' >;

// On the clock `dataUpdatedAt` uses. The query cache is restored from storage
// after this module loads, so anything older came from an earlier visit.
const LOADED_AT = Date.now();

/**
 * A revival step moves on outside the Dashboard: in checkout, on the hosting
 * activation page, in a restore. A site restored from storage predates this
 * page load, so it would show the step the user has just finished; refetch it.
 * A site fetched during this page load is kept as it is.
 */
async function refreshRestoredRevivalSite( site: NoticeSite ): Promise< NoticeSite > {
	if ( ! getAtomicRevivalStep( site ) ) {
		return site;
	}
	const query = siteBySlugQuery( site.slug );
	const updatedAt = queryClient.getQueryState( query.queryKey )?.dataUpdatedAt;
	if ( updatedAt === undefined || updatedAt >= LOADED_AT ) {
		return site;
	}
	return (
		( await queryClient.fetchQuery( { ...query, staleTime: 0, retry: false } ).catch( ignore ) ) ??
		site
	);
}

/**
 * Settle what the sitewide expiry notice needs before a site page paints, so it
 * can outrank the page's own notices. A plan with a notice of its own outranks
 * everything else. A Simple site with no plan may be past its revert, so its
 * latest transfer is fetched, unless its `atomic_revival_step` already settles
 * it; a step whose dismissal dates from the revert fetches the transfer too.
 * On a revival step, in grace or inside the revert window the dismissal stamp
 * is fetched as well, so a dismissal made in wp-admin is honoured. Nothing
 * here may block the page: failures are swallowed and retries are off, and
 * `useSiteExpiryNotice` renders nothing for an errored query. Purchases are
 * refetched only when the hook would find them stale too (`PURCHASES_STALE_TIME`),
 * so a persisted copy from an earlier visit cannot settle the stage; the
 * transfer probe is cached for a day (`TRANSFER_CACHE_TIME`), so a repeat call
 * for the same site within the day makes no request.
 */
export async function ensureSiteExpiryNoticeData( site: NoticeSite ): Promise< void > {
	const siteId = site.ID;
	const fetchDismissal = () =>
		queryClient.fetchQuery( { ...siteCurrentUserQuery( siteId ), retry: false } ).catch( ignore );

	const purchases = await queryClient
		.fetchQuery( {
			...sitePurchasesQuery( siteId ),
			staleTime: PURCHASES_STALE_TIME,
			retry: false,
		} )
		.catch( ignore );
	if ( ! purchases ) {
		return;
	}
	const purchase = pickSitewideExpiryPurchase( purchases );
	// The hook's test, so the two agree on whether the plan's notice shows.
	const stage = purchase
		? ( getPlanExpiryNotice( purchase, { scope: 'sitewide' } )?.stage ?? null )
		: null;
	if ( stage ) {
		if ( stage === 'grace' && ! site.is_wpcom_atomic ) {
			await fetchDismissal();
		}
		return;
	}
	const fetchTransfer = () =>
		queryClient
			.fetchQuery( { ...siteExpiryTransferQuery( siteId ), retry: false } )
			.catch( ignore );

	// A step can follow a new plan, or a site that is Atomic again.
	site = await refreshRestoredRevivalSite( site );
	const revivalStep = getAtomicRevivalStep( site );
	if ( revivalStep ) {
		if ( isDismissalDatedFromRevert( revivalStep ) ) {
			await fetchTransfer();
		}
		await fetchDismissal();
		return;
	}
	if ( site.is_wpcom_atomic || purchase || revivalStep === null ) {
		return;
	}

	const revertedAt = parseRevertedAt( await fetchTransfer() );
	if (
		revertedAt === null ||
		-getCalendarDaysUntil( new Date( revertedAt ) ) >= REVERT_NOTICE_DAYS
	) {
		return;
	}

	await fetchDismissal();
}
