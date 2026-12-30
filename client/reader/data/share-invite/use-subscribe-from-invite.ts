import { subscribeReadShareInviteMutation } from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
	invalidateFollowSensitiveCaches,
	patchReadSiteFollowStatusByBlogId,
} from 'calypso/reader/data/site-subscriptions';

/**
 * Subscribes to the sharer's blog from a shared-link invitation, and updates the same caches as
 * any other Reader follow.
 */
export function useSubscribeFromInvite() {
	const queryClient = useQueryClient();

	return useMutation( {
		...subscribeReadShareInviteMutation(),
		onSuccess: ( _response, { blogId } ) => {
			patchReadSiteFollowStatusByBlogId( queryClient, blogId, true );
			void invalidateFollowSensitiveCaches( queryClient );
		},
	} );
}
