import {
	fetchReadShareInvite,
	markReadShareInviteSeen,
	subscribeReadShareInvite,
	type ReadShareInviteRequest,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';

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

// Offline, React Query would pause these and Calypso would save them, share code included, to
// browser storage. Failing at once keeps the code out of it.
const networkMode = 'always' as const;

export const markReadShareInviteSeenMutation = () =>
	mutationOptions( {
		mutationFn: markReadShareInviteSeen,
		networkMode,
		meta: { statId: 'read-share-invite-seen-mark' },
	} );

export const subscribeReadShareInviteMutation = () =>
	mutationOptions( {
		mutationFn: subscribeReadShareInvite,
		networkMode,
		meta: { statId: 'read-share-invite-subscribe' },
	} );
