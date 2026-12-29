import { createReadShareCode, updateUserSettings, type UserSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { userSettingsQuery } from './account-settings';

type ReadShareInviteSettings = Pick<
	UserSettings,
	'share_invite_enabled' | 'share_invite_notice_seen'
>;

export const readShareCodeQuery = ( blogId?: number, postId?: number ) =>
	queryOptions( {
		queryKey: [ 'read', 'share-codes', blogId, postId ],
		// The endpoint is a POST because it creates the code on first use, but it always
		// returns the same code for the same user and post, so it's safe to read as a query.
		queryFn: () => createReadShareCode( { blogId: blogId!, postId: postId! } ),
		select: ( data ) => data.code,
		// Sharing can be turned off from another screen or tab, which revokes the code, so ask
		// again on each opening instead of keeping one.
		gcTime: 0,
		// A refusal (sharing off, private or unsupported post) won't change on retry, and the
		// share menu falls back to the plain link.
		retry: false,
		enabled: !! blogId && !! postId,
		// The code names the user who shared, so keep it out of the persisted cache.
		meta: { persist: false },
	} );

export const updateReadShareInviteSettingsMutation = ( queryClient: QueryClient ) =>
	mutationOptions( {
		meta: { statId: 'read-share-invite-update' },
		mutationFn: ( settings: ReadShareInviteSettings ) => updateUserSettings( settings ),
		onSuccess: ( newData, variables ) => {
			queryClient.setQueryData(
				userSettingsQuery().queryKey,
				( oldData ) => oldData && { ...oldData, ...newData }
			);
			// Turning sharing off revokes every code, and turning it back on mints new ones.
			if ( 'share_invite_enabled' in variables ) {
				queryClient.removeQueries( { queryKey: [ 'read', 'share-codes' ] } );
			}
		},
	} );
