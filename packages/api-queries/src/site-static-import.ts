import {
	STATIC_SITE_IMPORT_TERMINAL_STATES,
	approveStaticSiteImportSession,
	createStaticSiteImportSession,
	fetchStaticSiteImportSession,
	getStaticSiteImportErrorCode,
	isWpError,
	requestStaticSiteImportHandoff,
} from '@automattic/api-core';
import {
	mutationOptions,
	queryOptions,
	useMutation,
	useQuery,
	useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { siteQueryFilter } from './site';
import { wowFunnelPendingQuery } from './site-wow-funnel';
import type {
	ApproveStaticSiteImportSessionParams,
	StaticSiteImportHandoffParams,
	StaticSiteImportSession,
	StaticSiteImportState,
} from '@automattic/api-core';

const POLL_INTERVAL = 5000;

export const staticSiteImportSessionQuery = ( sessionId: string ) =>
	queryOptions( {
		queryKey: [ 'static-site-import-session', sessionId ],
		queryFn: () => fetchStaticSiteImportSession( sessionId ),
		meta: { persist: false },
	} );

/** A 4xx will not change by asking again; anything else is worth another try. */
export const isPermanentStaticSiteImportError = ( error: unknown ) =>
	isWpError( error ) && error.status < 500;

/**
 * How long a session that has been read keeps being polled through 4xx errors. One failed poll would
 * otherwise freeze a move that is still running on its last state.
 */
const POLL_THROUGH_ERRORS_FOR = 60000;

export const pollStaticSiteImportSessionUntil =
	( states: readonly StaticSiteImportState[] ) =>
	( query: {
		state: {
			data?: StaticSiteImportSession;
			error?: unknown;
			dataUpdatedAt?: number;
			errorUpdatedAt?: number;
		};
	} ) => {
		const { data, error, dataUpdatedAt = 0, errorUpdatedAt = 0 } = query.state;
		if ( isPermanentStaticSiteImportError( error ) ) {
			// A session never read can't be, but one read before may only have failed this once.
			if ( ! data || errorUpdatedAt - dataUpdatedAt > POLL_THROUGH_ERRORS_FOR ) {
				return false;
			}
		}
		return data?.state && states.includes( data.state ) ? false : POLL_INTERVAL;
	};

export const createStaticSiteImportSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-create' },
		mutationFn: ( sourceUrl: string ) => createStaticSiteImportSession( sourceUrl ),
	} );

export const approveStaticSiteImportSessionMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-approve' },
		mutationFn: ( params: ApproveStaticSiteImportSessionParams ) =>
			approveStaticSiteImportSession( params ),
	} );

export const staticSiteImportHandoffMutation = () =>
	mutationOptions( {
		meta: { statId: 'static-site-import-handoff' },
		mutationFn: ( params: StaticSiteImportHandoffParams ) =>
			requestStaticSiteImportHandoff( params ),
	} );

export interface StaticSiteImport {
	/**
	 * - moving: the move is running.
	 * - finished / failed: the move itself reported that state.
	 * - stalled: naming this site as the destination failed; asking again may work.
	 * - unavailable: this move can't be read for this viewer (another account's move,
	 *   a wrong or expired link). It isn't a failed move.
	 */
	status: 'moving' | 'finished' | 'failed' | 'stalled' | 'unavailable';
	session?: StaticSiteImportSession;
	/** A site check refused the built site, so no other route applies. */
	isRefused?: boolean;
	/** Set when the move is stalled: asks again to name this site as the destination. */
	retry?: () => void;
	/** Where a finished preview opens past Coming Soon, once the server has made its share link. */
	previewUrl?: string;
	/** A finished move is still finding out whether the site is a preview, or waiting on its share link. */
	isLookingUpPreview?: boolean;
}

// The share link is made when the build lands, so a finished preview can briefly read without one.
const PREVIEW_URL_POLL_INTERVAL = 3000;
const PREVIEW_URL_MAX_POLLS = 10;

/**
 * Follows a site's import, and names the site as its destination once the move can take one.
 * @param siteId              The site the move is for.
 * @param sessionId           The move's import session.
 * @param options             Options.
 * @param options.approve     Whether to name the site as the destination. A preview built for the
 *                            move already is, through the funnel, so asking again only risks an error.
 * @param options.launch      Whether the site goes live once the move lands on it: true for a site
 *                            this move's checkout created.
 */
export function useStaticSiteImport(
	siteId: number,
	sessionId?: string,
	{ approve: shouldApprove = true, launch = false }: { approve?: boolean; launch?: boolean } = {}
): StaticSiteImport | null {
	const {
		data: session,
		error: sessionError,
		refetch,
	} = useQuery( {
		...staticSiteImportSessionQuery( sessionId ?? '' ),
		enabled: Boolean( sessionId ),
		refetchInterval: pollStaticSiteImportSessionUntil( STATIC_SITE_IMPORT_TERMINAL_STATES ),
	} );
	const { mutate: approve, error: approveError } = useMutation(
		approveStaticSiteImportSessionMutation()
	);

	// Checkout was the consent, so name this site as the destination right away.
	// The server delivers as soon as the build lands, even if the user has left.
	// `site_url` is set once delivery is bound, after which there's nothing to approve.
	const hasRequestedApproval = useRef( false );
	useEffect( () => {
		if (
			! shouldApprove ||
			! sessionId ||
			hasRequestedApproval.current ||
			! session ||
			session.site_url ||
			STATIC_SITE_IMPORT_TERMINAL_STATES.includes( session.state )
		) {
			return;
		}
		hasRequestedApproval.current = true;
		approve( { sessionId, destinationBlogId: siteId, launch }, { onSettled: () => refetch() } );
	}, [ approve, launch, refetch, session, sessionId, shouldApprove, siteId ] );

	// Only a finished move can be a preview with a share link, and the lookup is per user, not per site.
	const isFinished = Boolean( sessionId ) && session?.state === 'finished';

	// A site the move launches goes live as its move finishes, so the site read while it ran is out of date.
	const queryClient = useQueryClient();
	useEffect( () => {
		if ( isFinished ) {
			queryClient.invalidateQueries( siteQueryFilter( siteId ) );
		}
	}, [ isFinished, queryClient, siteId ] );
	const {
		data: pending,
		isPending: isPendingLoading,
		isFetching: isFetchingPending,
	} = useQuery( {
		...wowFunnelPendingQuery(),
		enabled: isFinished,
		staleTime: 0,
		refetchInterval: ( query ) => {
			const preview = query.state.data?.preview_sites?.find( ( p ) => p.blog_id === siteId );
			return preview && ! preview.share_url && query.state.dataUpdateCount < PREVIEW_URL_MAX_POLLS
				? PREVIEW_URL_POLL_INTERVAL
				: false;
		},
	} );
	const preview = isFinished
		? pending?.preview_sites?.find( ( p ) => p.blog_id === siteId )
		: undefined;
	const pendingPolls =
		queryClient.getQueryState( wowFunnelPendingQuery().queryKey )?.dataUpdateCount ?? 0;
	// A list read before the build landed may not name this site yet, so a refresh still counts.
	const isLookingUpPreview =
		isFinished &&
		! preview?.share_url &&
		( isPendingLoading ||
			isFetchingPending ||
			Boolean( preview && pendingPolls < PREVIEW_URL_MAX_POLLS ) );

	if ( ! sessionId ) {
		return null;
	}

	// Only the move's own state decides finished or failed, so a passing error can't
	// make a move that's still running look final.
	if ( session?.state === 'failed' ) {
		return {
			status: 'failed',
			session,
			isRefused: session.receipt?.code === 'static_site_capture_blocked',
		};
	}
	if ( isFinished ) {
		return {
			status: 'finished',
			session,
			previewUrl: preview?.share_url || undefined,
			isLookingUpPreview,
		};
	}
	if ( ! session && isPermanentStaticSiteImportError( sessionError ) ) {
		return { status: 'unavailable' };
	}

	const approveErrorCode = getStaticSiteImportErrorCode( approveError );
	const isStalled =
		Boolean( approveError ) &&
		! session?.site_url &&
		approveErrorCode !== 'static_site_import_session_already_approved' &&
		approveErrorCode !== 'static_site_import_session_approval_in_progress';
	if ( isStalled ) {
		return {
			status: 'stalled',
			session,
			retry: () => {
				approve( { sessionId, destinationBlogId: siteId }, { onSettled: () => refetch() } );
			},
		};
	}

	return { status: 'moving', session };
}
