import {
	discardPreviewSite,
	fetchClaimablePreviewSite,
	fetchWowFunnelPending,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const wowFunnelPendingQuery = () =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'pending' ],
		queryFn: fetchWowFunnelPending,
		// A held site changes state when its owner pays or its hold lapses, neither of which
		// happens while they sit on a page that only wants to point them at checkout.
		staleTime: 5 * 60 * 1000,
	} );

export const claimablePreviewSiteQuery = ( blogId: number ) =>
	queryOptions( {
		queryKey: [ 'wow-funnel', 'claimable-preview', blogId ],
		queryFn: () => fetchClaimablePreviewSite( blogId ),
		staleTime: 5 * 60 * 1000,
		// Checkout waits for this, and works without it.
		retry: false,
		refetchInterval: ( { state } ) => ( state.data?.status === 'setting_up' ? 3000 : false ),
		// It has the link that lets anyone see the site.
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
