import {
	STATIC_SITE_IMPORT_TERMINAL_STATES,
	getStaticSiteImportErrorCode,
} from '@automattic/api-core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { siteQueryFilter } from './site';
import {
	approveStaticSiteImportSessionMutation,
	isPermanentStaticSiteImportError,
	pollStaticSiteImportSessionUntil,
	staticSiteImportSessionQuery,
} from './static-site-import-session';
import { wowFunnelPendingQuery } from './wow-funnel-pending';
import type { StaticSiteImportSession } from '@automattic/api-core';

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
	/** The site is an unpaid preview site, known once the move has finished. */
	isPreview?: boolean;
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
	const pendingState = queryClient.getQueryState( wowFunnelPendingQuery().queryKey );
	const pendingPolls = pendingState?.dataUpdateCount ?? 0;
	const pendingReads = pendingPolls + ( pendingState?.errorUpdateCount ?? 0 );
	// Later reads, such as a refetch on window focus, aren't part of the lookup, or the
	// Overview would flip back to the progress each time the tab comes back into view.
	const [ readsAtFinish, setReadsAtFinish ] = useState< number | null >( null );
	if ( isFinished && readsAtFinish === null ) {
		setReadsAtFinish( pendingReads );
	}
	const hasReadSinceFinish = readsAtFinish !== null && pendingReads > readsAtFinish;
	// A list read before the build landed may not name this site yet, so a refresh still counts.
	const isLookingUpPreview =
		isFinished &&
		! preview?.share_url &&
		( isPendingLoading ||
			( isFetchingPending && ! hasReadSinceFinish ) ||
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
			isPreview: Boolean( preview ),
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
