import { fetchAtomicTransfers, fetchLatestAtomicTransfer, isWpError } from '@automattic/api-core';
import {
	siteCurrentUserQuery,
	siteHomeLayoutQuery,
	sitePurchasesQuery,
} from '@automattic/api-queries';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { getCalendarDaysUntil } from '../../utils/datetime';
import {
	getPlanExpiryNotice,
	getSitewideExpiryStage,
	pickSitewideExpiryPurchase,
} from '../plan-expiry-notice';
import { isAtomicRevivalCopyTranslated } from './atomic-revival-notice';
import {
	findPlanExpiryNoticeDismissMetaKey,
	getPurchaseExpiryCutoff,
	isPlanExpiryNoticeDismissed,
} from './dismissal';
import { getAtomicRevivalStep } from './get-atomic-revival-step';
import type { PlanExpiryNoticeStage } from '../plan-expiry-notice';
import type { AtomicRevivalStep } from './get-atomic-revival-step';
import type { AtomicTransfer, HomeLayout, Purchase } from '@automattic/api-core';

/**
 * How long after the automatic revert support can still restore the site;
 * matches wp-admin. Measured in the viewer's calendar days against a UTC
 * revert instant, so it can end a day early or late relative to wp-admin for
 * a viewer far from UTC; accepted for a 30-day support window.
 */
export const REVERT_NOTICE_DAYS = 30;

/** How long a fetched purchases list stays fresh for the notice; every site page mounts the arbiter, so the client's stale-at-once default would refetch on each navigation. */
export const PURCHASES_STALE_TIME = 5 * 60 * 1000;

/** A revert cannot un-happen within a day, and the negative answer -- no transfer yet -- is the common case for a Free site; caching it this long is what keeps the probe from costing every hover-preload and navigation. */
export const TRANSFER_CACHE_TIME = 24 * 60 * 60 * 1000;

export interface SiteExpiryNoticeOptions {
	/**
	 * Whether the current screen is the site's landing page. The early warning,
	 * more than a week before expiry, shows only there; wp-admin limits it to
	 * its Dashboard the same way.
	 */
	isDashboardScreen: boolean;

	/** Tells the plan's owner from any other administrator. */
	currentUserId: number;

	/** An Atomic site still has its plan, is about to be reverted, or has come back from a revert; only a Simple site can be past the revert. */
	isAtomic: boolean;

	/** The site's plan can host Atomic: a Simple site on one may be back from the revert, ready to activate hosting again. */
	hasAtomicFeature?: boolean;
	locale: string;
}

export interface SiteExpiryPurchaseState {
	kind: 'purchase';
	purchase: Purchase;
	stage: PlanExpiryNoticeStage;
	isPlanOwner: boolean;
	/** The per-site meta key a dismissal writes to, only where the notice is dismissible. */
	dismissMetaKey?: string;
}

export interface SiteExpiryRevertedState {
	kind: 'reverted';
	/** Milliseconds since the epoch. */
	revertedAt: number;
	/** The per-site meta key a dismissal writes to, when the site exposes it. */
	dismissMetaKey?: string;
}

export interface SiteExpiryRevivalState {
	kind: 'revival';
	step: AtomicRevivalStep;
	/** The automatic revert, in milliseconds; unknown for `restore-backup`, whose revert is an earlier transfer than the latest. */
	revertedAt?: number;
	/** My Home's view the step comes from; dismissing the notice skips it. */
	viewName?: string;
}

export type SiteExpiryNoticeState =
	SiteExpiryPurchaseState | SiteExpiryRevertedState | SiteExpiryRevivalState;

/**
 * Everything but the early warning outranks the page's own notices. A revival
 * step does so only on the site's landing page: it has no end date, and the
 * site is usable while it waits.
 */
export function isUrgentState( state: SiteExpiryNoticeState, isDashboardScreen: boolean ): boolean {
	if ( state.kind === 'revival' ) {
		return isDashboardScreen;
	}
	return state.kind === 'reverted' || state.stage !== 'early-warning';
}

/**
 * The revert time in milliseconds, or null when the transfer is not the
 * automatic expiry revert. `reverted_at` is `Y-m-d H:i:s` in UTC.
 */
export function parseRevertedAt( transfer: AtomicTransfer | null | undefined ): number | null {
	if (
		! transfer ||
		transfer.status !== 'reverted' ||
		! transfer.reverted_for_expired_plan ||
		! transfer.reverted_at
	) {
		return null;
	}
	const revertedAt = new Date( transfer.reverted_at.replace( ' ', 'T' ) + 'Z' ).getTime();
	return Number.isNaN( revertedAt ) ? null : revertedAt;
}

function isClientError( error: unknown ): boolean {
	return isWpError( error ) && error.status >= 400 && error.status < 500;
}

/**
 * The site's latest Atomic transfer, cached for a day (`TRANSFER_CACHE_TIME`):
 * a 404 -- never transferred -- is mapped to `null` rather than left as a
 * query error, so the common negative answer for a Free site is a cached
 * value instead of a repeated failed probe. A distinct key from
 * `siteLatestAtomicTransferQuery`: that shared query is typed `AtomicTransfer`
 * and errors on a 404, and other consumers rely on that.
 */
export function siteExpiryTransferQuery( siteId: number ) {
	return queryOptions( {
		queryKey: [ 'site', siteId, 'expiry-notice', 'transfer' ],
		queryFn: () => fetchOrNullOnClientError( () => fetchLatestAtomicTransfer( siteId ) ),
		staleTime: TRANSFER_CACHE_TIME,
		// Kept explicit rather than relying on the shared client's retry
		// defaults, so this query's retry behaviour doesn't drift with them.
		retry: ( failureCount: number, error: unknown ) => ! isClientError( error ) && failureCount < 3,
	} );
}

/**
 * Every transfer an Atomic site has had, cached for a day like the latest:
 * one that was reverted before the site moved back may have a backup to
 * restore. An answer the viewer may not see (a 4xx) is `null`.
 */
export function siteExpiryTransfersQuery( siteId: number ) {
	return queryOptions( {
		queryKey: [ 'site', siteId, 'expiry-notice', 'transfers' ],
		queryFn: () => fetchOrNullOnClientError( () => fetchAtomicTransfers( siteId ) ),
		staleTime: TRANSFER_CACHE_TIME,
		retry: ( failureCount: number, error: unknown ) => ! isClientError( error ) && failureCount < 3,
	} );
}

async function fetchOrNullOnClientError< T >( fetch: () => Promise< T > ): Promise< T | null > {
	try {
		return await fetch();
	} catch ( error ) {
		if ( isClientError( error ) ) {
			return null;
		}
		throw error;
	}
}

/**
 * The revival step the site's own data points to, which My Home's layout
 * must confirm before it shows: a Simple site past the automatic revert
 * renews its plan, or activates hosting once it has a plan that can host
 * Atomic; an Atomic site with a reverted transfer behind it restores a backup.
 * Only a candidate's layout is asked for, since the server builds all of My
 * Home to answer.
 */
export function getRevivalCandidateStep( {
	isAtomic,
	hasAtomicFeature,
	revertedAt,
	transfers,
}: {
	isAtomic: boolean;
	hasAtomicFeature: boolean;
	revertedAt: number | null;
	transfers: AtomicTransfer[] | null | undefined;
} ): AtomicRevivalStep | null {
	if ( isAtomic ) {
		const hasRevertedTransfer =
			Array.isArray( transfers ) && transfers.some( ( { status } ) => status === 'reverted' );
		return hasRevertedTransfer ? 'restore-backup' : null;
	}
	if ( revertedAt === null ) {
		return null;
	}
	return hasAtomicFeature ? 'activate-hosting' : 'renew-plan';
}

/**
 * What My Home's layout makes of a candidate: its step, `'generic'` for the
 * generic reverted notice, or null for nothing. The generic notice stands in
 * only when the layout could not answer, or for `renew-plan` copy not yet
 * translated. A layout without the step means the reader dismissed the flow
 * (here or on My Home) or My Home has something more pressing; the generic
 * notice would say the same thing again, and would pop into the slot a
 * dismissal just emptied.
 */
export function resolveRevivalStep(
	candidateStep: AtomicRevivalStep,
	layout: HomeLayout | undefined,
	hasLayoutFailed: boolean
): AtomicRevivalStep | 'generic' | null {
	if ( hasLayoutFailed ) {
		return 'generic';
	}
	// A cached layout from an earlier step is stale; the loader refetches it.
	if ( getAtomicRevivalStep( layout ) !== candidateStep ) {
		return null;
	}
	if ( isAtomicRevivalCopyTranslated( candidateStep ) ) {
		return candidateStep;
	}
	return candidateStep === 'renew-plan' ? 'generic' : null;
}

/**
 * Everything the sitewide expiry banner needs to know about one site, or null
 * when nothing should show. Plain queries, not suspense: the dashboard's route
 * loader has already settled them (see `ensureSiteExpiryNoticeData`), and a
 * query the loader let fail must render nothing rather than throw to an error
 * boundary.
 */
export function useSiteExpiryNotice(
	siteId: number,
	{
		isDashboardScreen,
		currentUserId,
		isAtomic,
		hasAtomicFeature = false,
		locale,
	}: SiteExpiryNoticeOptions
): SiteExpiryNoticeState | null {
	// Hosts may render before a site is selected; `0` must never hit the API.
	const { data: purchases, isSuccess: hasPurchases } = useQuery( {
		...sitePurchasesQuery( siteId ),
		enabled: siteId > 0,
		staleTime: PURCHASES_STALE_TIME,
	} );
	const purchase = purchases ? pickSitewideExpiryPurchase( purchases ) : null;

	// Derived from the notice itself, not from `getSitewideExpiryStage`: an
	// auto-renewing annual plan before its first renewal attempt has a stage
	// window but no notice, and a candidate must never self-null.
	const stage = purchase
		? ( getPlanExpiryNotice( purchase, { scope: 'sitewide', locale } )?.stage ?? null )
		: null;

	// As in wp-admin: an Atomic site in grace still has plugins and themes to lose.
	const isDismissibleGrace = stage === 'grace' && ! isAtomic;

	// A plan notice outranks everything below. Past its window (the loader's
	// test too, so the two agree), a Simple site with no plan, or with one that
	// can host Atomic again, may be past the revert, and an Atomic site may have
	// come back from one.
	const isPastPlanNotice = hasPurchases && ! ( purchase && getSitewideExpiryStage( purchase ) );
	const mayBeReverted = isPastPlanNotice && ! isAtomic && ( ! purchase || hasAtomicFeature );
	const mayBeRevived = isPastPlanNotice && isAtomic;

	const { data: latestTransfer, isPending: isTransferPending } = useQuery( {
		...siteExpiryTransferQuery( siteId ),
		enabled: mayBeReverted,
		// The 404 for a site that was never transferred is a cached answer, not
		// a failure: the loader stored it, and refetching it on mount would make
		// the first render pending and the notice pop in a round trip late. This
		// also means a 5xx left behind by the loader is not retried on mount
		// either -- the notice stays silent until a window-focus refetch or a
		// reload, which is preferred to a late pop-in.
		retryOnMount: false,
	} );
	const { data: transfers, isPending: isTransfersPending } = useQuery( {
		...siteExpiryTransfersQuery( siteId ),
		enabled: mayBeRevived,
		retryOnMount: false,
	} );
	const revertedAt = mayBeReverted ? parseRevertedAt( latestTransfer ) : null;

	const candidateStep =
		mayBeReverted || mayBeRevived
			? getRevivalCandidateStep( { isAtomic, hasAtomicFeature, revertedAt, transfers } )
			: null;
	const { data: layout, status: layoutStatus } = useQuery( {
		...siteHomeLayoutQuery( siteId ),
		enabled: candidateStep !== null,
		retryOnMount: false,
	} );
	const revival =
		candidateStep && layoutStatus !== 'pending'
			? resolveRevivalStep( candidateStep, layout, layoutStatus === 'error' )
			: null;

	// The generic notice keeps its 30-day window and its wp-admin dismissal.
	const isInRevertWindow =
		! purchase &&
		revertedAt !== null &&
		-getCalendarDaysUntil( new Date( revertedAt ) ) < REVERT_NOTICE_DAYS;
	const showsRevertedNotice = isInRevertWindow && revival === 'generic';

	// `dataUpdatedAt` rather than `isFetchedAfterMount`: the loader has usually
	// fetched the meta already, and a cache the loader filled is a fetch too.
	const { data: currentUser, dataUpdatedAt: currentUserUpdatedAt } = useQuery( {
		...siteCurrentUserQuery( siteId ),
		enabled: showsRevertedNotice || isDismissibleGrace,
	} );

	// A dismissal made on another surface only arrives with this fetch, so a
	// cached copy from before it would flash the notice back up; a failed fetch hides it too.
	function unlessDismissed< T extends SiteExpiryNoticeState >(
		state: T,
		referenceTime: number
	): T | null {
		if ( currentUserUpdatedAt === 0 ) {
			return null;
		}
		const dismissMetaKey = findPlanExpiryNoticeDismissMetaKey( currentUser?.meta, siteId );
		if (
			dismissMetaKey &&
			isPlanExpiryNoticeDismissed( currentUser?.meta?.[ dismissMetaKey ], referenceTime )
		) {
			return null;
		}
		return { ...state, dismissMetaKey };
	}

	if ( purchase && stage ) {
		if ( stage === 'early-warning' && ! isDashboardScreen ) {
			return null;
		}
		const state: SiteExpiryPurchaseState = {
			kind: 'purchase',
			purchase,
			stage,
			isPlanOwner: String( purchase.user_id ) === String( currentUserId ),
		};
		return isDismissibleGrace
			? unlessDismissed( state, getPurchaseExpiryCutoff( purchase.expiry_date ) )
			: state;
	}

	if (
		( mayBeReverted && isTransferPending ) ||
		( mayBeRevived && isTransfersPending ) ||
		( candidateStep && layoutStatus === 'pending' )
	) {
		return null;
	}

	if ( revival && revival !== 'generic' ) {
		return {
			kind: 'revival',
			step: revival,
			...( revertedAt === null ? {} : { revertedAt } ),
			...( layout?.view_name ? { viewName: layout.view_name } : {} ),
		};
	}

	if ( ! showsRevertedNotice || revertedAt === null ) {
		return null;
	}

	return unlessDismissed( { kind: 'reverted', revertedAt }, revertedAt );
}
