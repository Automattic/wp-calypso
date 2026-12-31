import { createReadShareCode } from '@automattic/api-core';
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { userSettingsMutation, userSettingsQuery } from './account-settings';
import { queryClient } from './query-client';

export const readShareCodeQuery = ( blogId?: number, postId?: number ) =>
	queryOptions( {
		queryKey: [ 'read', 'share-codes', blogId, postId ],
		// The endpoint is a POST because it creates the code on first use, but it always
		// returns the same code for the same user and post, so it's safe to read as a query.
		// Reading `signal` makes React Query drop an unfinished request when the menu closes, so
		// reopening it asks again instead of taking the earlier opening's code.
		queryFn: async ( { signal } ) => {
			const response = await createReadShareCode( { blogId: blogId!, postId: postId! } );
			signal.throwIfAborted();
			return response;
		},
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

export const updateReadShareInviteMutation = ( client: QueryClient = queryClient ) => {
	const settingsMutation = userSettingsMutation( client );
	return mutationOptions( {
		...settingsMutation,
		meta: { statId: 'read-share-invite-update' },
		onSuccess: async ( ...args ) => {
			// A read that started before the save could bring the old setting back.
			await client.cancelQueries( { queryKey: userSettingsQuery().queryKey } );
			// Turning sharing off revokes every code, and turning it back on mints new ones.
			client.removeQueries( { queryKey: [ 'read', 'share-codes' ] } );
			return settingsMutation.onSuccess?.( ...args );
		},
	} );
};
