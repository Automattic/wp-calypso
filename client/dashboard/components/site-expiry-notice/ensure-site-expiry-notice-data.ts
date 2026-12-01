import { DotcomFeatures } from '@automattic/api-core';
import {
	queryClient,
	siteCurrentUserQuery,
	siteHomeLayoutQuery,
	sitePurchasesQuery,
} from '@automattic/api-queries';
import { getCalendarDaysUntil } from '../../utils/datetime';
import { hasPlanFeature } from '../../utils/site-features';
import { getSitewideExpiryStage, pickSitewideExpiryPurchase } from '../plan-expiry-notice';
import { getAtomicRevivalStep } from './get-atomic-revival-step';
import {
	PURCHASES_STALE_TIME,
	REVERT_NOTICE_DAYS,
	getRevivalCandidateStep,
	parseRevertedAt,
	resolveRevivalStep,
	siteExpiryTransferQuery,
	siteExpiryTransfersQuery,
} from './use-site-expiry-notice';
import type { AtomicRevivalStep } from './get-atomic-revival-step';
import type { Site } from '@automattic/api-core';

const ignore = () => undefined;

/**
 * Settle what the sitewide expiry notice needs before a site page paints, so it
 * can outrank the page's own notices. Past any plan notice, a Simple site with
 * no plan, or one that can host Atomic, may be past its revert, so its latest
 * transfer is fetched; an Atomic site may be back from one, so its transfers
 * are. Only a revival candidate has My Home's layout fetched. In grace, or
 * where the generic reverted notice is to show, the dismissal stamp is
 * fetched too, so a dismissal made in wp-admin is honoured. Nothing here may
 * block the page: failures are swallowed and
 * retries are off, and `useSiteExpiryNotice` renders nothing for an errored query. Purchases are
 * refetched only when the hook would find them stale too (`PURCHASES_STALE_TIME`),
 * so a persisted copy from an earlier visit cannot settle the stage; the
 * transfer probes and the layout are cached for a day, so a repeat call for
 * the same site within the day makes no request.
 */
export async function ensureSiteExpiryNoticeData(
	site: Pick< Site, 'ID' | 'is_wpcom_atomic' > & Partial< Pick< Site, 'plan' > >
): Promise< void > {
	const siteId = site.ID;
	const hasAtomicFeature = hasPlanFeature( site, DotcomFeatures.ATOMIC );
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
	const stage = purchase ? getSitewideExpiryStage( purchase ) : null;
	if ( stage ) {
		if ( stage === 'grace' && ! site.is_wpcom_atomic ) {
			await fetchDismissal();
		}
		return;
	}

	if ( site.is_wpcom_atomic ) {
		const transfers = await queryClient
			.fetchQuery( { ...siteExpiryTransfersQuery( siteId ), retry: false } )
			.catch( ignore );
		const candidateStep = getRevivalCandidateStep( {
			hasAtomicFeature,
			revertedAt: null,
			transfers,
		} );
		if ( candidateStep ) {
			await fetchLayout( siteId, candidateStep );
		}
		return;
	}

	if ( purchase && ! hasAtomicFeature ) {
		return;
	}

	const transfer = await queryClient
		.fetchQuery( { ...siteExpiryTransferQuery( siteId ), retry: false } )
		.catch( ignore );
	const revertedAt = parseRevertedAt( transfer );
	const candidateStep = getRevivalCandidateStep( { hasAtomicFeature, revertedAt } );
	if ( revertedAt === null || ! candidateStep ) {
		return;
	}

	const layout = await fetchLayout( siteId, candidateStep );
	const revival = resolveRevivalStep( candidateStep, layout, layout === undefined );
	if (
		purchase ||
		revival !== 'generic' ||
		-getCalendarDaysUntil( new Date( revertedAt ) ) >= REVERT_NOTICE_DAYS
	) {
		return;
	}

	await fetchDismissal();
}

/**
 * Undefined when the fetch failed. A cached layout on another revival step
 * predates the site moving on, so it is refetched rather than holding the
 * notice back for a day.
 */
async function fetchLayout( siteId: number, candidateStep: AtomicRevivalStep ) {
	const query = siteHomeLayoutQuery( siteId );
	const cachedStep = getAtomicRevivalStep( queryClient.getQueryData( query.queryKey ) );
	const isStale = cachedStep !== null && cachedStep !== candidateStep;
	return queryClient.fetchQuery( isStale ? { ...query, staleTime: 0 } : query ).catch( ignore );
}
