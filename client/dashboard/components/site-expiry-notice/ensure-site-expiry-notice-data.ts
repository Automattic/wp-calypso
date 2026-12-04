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

/**
 * The step advances outside the Dashboard (checkout, hosting activation, a
 * restore), so a cached copy may show a finished step. Always refetch the site.
 */
async function refreshRevivalSite( site: NoticeSite ): Promise< NoticeSite > {
	if ( ! getAtomicRevivalStep( site ) ) {
		return site;
	}
	return (
		( await queryClient
			.fetchQuery( { ...siteBySlugQuery( site.slug ), staleTime: 0, retry: false } )
			.catch( ignore ) ) ?? site
	);
}

/**
 * Settle what the sitewide expiry notice needs before a site page paints, so it
 * can outrank the page's own notices. A plan with its own notice wins. Next comes
 * `atomic_revival_step`; it needs the transfer only when its dismissal dates from
 * the revert. A Simple site with no plan and no step option may be past its
 * revert, so its latest transfer is fetched. On a step, in grace or inside the
 * revert window the dismissal stamp is fetched too, so a wp-admin dismissal
 * counts. Nothing here may block the page: failures are swallowed, retries are
 * off, and `useSiteExpiryNotice` renders nothing for an errored query. Purchases are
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
	// Same test as the hook, so both agree on whether the plan's notice shows.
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

	// Later steps come after a new plan or on an Atomic site, so check the step first.
	site = await refreshRevivalSite( site );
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
