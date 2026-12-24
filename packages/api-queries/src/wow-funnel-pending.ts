import {
	createPreviewSiteGuestLink,
	discardPreviewSite,
	fetchClaimablePreviewSite,
	fetchWowFunnelPending,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const wowFunnelPendingQuery = () =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'pending' ],
		queryFn: () => fetchWowFunnelPending(),
		// A held site changes state when its owner pays or its hold lapses, neither of which
		// happens while they sit on a page that only wants to point them at checkout.
		staleTime: 5 * 60 * 1000,
	} );

/**
 * Rejects unless this browser holds the preview's claim cookie, which scripts can't read: only then
 * does the guest link endpoint get as far as making a link, or saying why it can't yet.
 */
const checkCanClaimPreviewSite = ( blogId: number ) =>
	createPreviewSiteGuestLink( blogId ).catch( ( error: { code?: string } ) => {
		if ( error.code !== 'preview_site_not_ready' && error.code !== 'preview_site_rate_limited' ) {
			throw error;
		}
	} );

/**
 * The preview site this browser can claim. Anyone can put a site's ID in checkout's address, so
 * without the claim cookie it fails, and no one is shown, or sent to, a site that isn't theirs.
 */
export const claimablePreviewSiteQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'claimable-preview', blogId ],
		queryFn: async () => {
			const [ site ] = await Promise.all( [
				fetchClaimablePreviewSite( blogId ),
				checkCanClaimPreviewSite( blogId ),
			] );
			return site;
		},
		staleTime: 5 * 60 * 1000,
		// Checkout waits for this, and works without it.
		retry: false,
		meta: { persist: false },
	} );

/** A link works once, so it's never reused: each frame that mounts gets its own. */
export const previewSiteGuestLinkQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'preview-guest-link', blogId ],
		queryFn: () => createPreviewSiteGuestLink( blogId ),
		staleTime: Infinity,
		gcTime: 0,
		retry: ( failureCount, error: { code?: string } ) =>
			error.code === 'preview_site_not_ready' && failureCount < 40,
		retryDelay: 3000,
		meta: { persist: false },
	} );

export const previewSiteDeleteMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'preview-site-delete' },
		mutationFn: () => discardPreviewSite( siteId ),
		onSuccess: () => {
			// Delay the invalidation for the redirection to complete first, as siteDeleteMutation does.
			window.setTimeout( () => {
				queryClient.invalidateQueries( wowFunnelPendingQuery() );
				queryClient.invalidateQueries( { queryKey: [ 'site', siteId ] } );
				queryClient.invalidateQueries( { queryKey: [ 'sites' ] } );
			}, 1000 );
		},
	} );
