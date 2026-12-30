import { fetchUserSettings, updateUserSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { clearQueryClient, queryClient } from './query-client';

export const userSettingsQuery = () =>
	queryOptions( {
		queryKey: [ 'me', 'settings' ],
		queryFn: fetchUserSettings,
		meta: { persist: false },
	} );

// Calypso boots its own QueryClient, so callers outside the Dashboard pass theirs.
export const userSettingsMutation = ( client: QueryClient = queryClient ) =>
	mutationOptions( {
		meta: { statId: 'user-settings-update' },
		mutationFn: updateUserSettings,
		onSuccess: async ( newData, variables ) => {
			if ( 'share_invite_enabled' in variables ) {
				// A read that started before the save could bring the old setting back.
				await client.cancelQueries( { queryKey: userSettingsQuery().queryKey } );
				// Turning sharing off revokes every code, and turning it back on mints new ones.
				client.removeQueries( { queryKey: [ 'read', 'share-codes' ] } );
			}

			client.setQueryData(
				userSettingsQuery().queryKey,
				( oldData ) =>
					oldData && {
						...oldData,
						...newData,
					}
			);

			if ( variables.language ) {
				clearQueryClient();
			}
		},
	} );
