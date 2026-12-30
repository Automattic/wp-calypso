import {
	fetchReadShareInvite,
	markReadShareInviteSeen,
	subscribeReadShareInvite,
	type ReadShareInviteRequest,
} from '@automattic/api-core';
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { getSiteSubscriptionsQueryKey } from './reader-follows';

export const readShareInviteQuery = ( request: ReadShareInviteRequest ) =>
	queryOptions( {
		queryKey: [ 'read', 'share-invite', request ],
		queryFn: () => fetchReadShareInvite( request ),
		gcTime: 0,
		staleTime: 0,
		retry: false,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		meta: { persist: false },
	} );

export const markReadShareInviteSeenMutation = () =>
	mutationOptions( {
		mutationFn: markReadShareInviteSeen,
		meta: { statId: 'read-share-invite-seen-mark' },
	} );

export const subscribeReadShareInviteMutation = ( queryClient: QueryClient ) =>
	mutationOptions( {
		mutationFn: subscribeReadShareInvite,
		meta: { statId: 'read-share-invite-subscribe' },
		onSuccess: ( _response, { blogId } ) => {
			void queryClient.invalidateQueries( { queryKey: getSiteSubscriptionsQueryKey() } );
			void queryClient.invalidateQueries( { queryKey: [ 'read', 'sites', blogId ] } );
		},
	} );
