import { fetchUserSettings, updateUserSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { clearQueryClient, queryClient } from './query-client';

export const userSettingsQuery = () =>
	queryOptions( {
		queryKey: [ 'me', 'settings' ],
		queryFn: fetchUserSettings,
		meta: { persist: false },
	} );

export const userSettingsMutation = () =>
	mutationOptions( {
		meta: { statId: 'user-settings-update' },
		mutationFn: updateUserSettings,
		onSuccess: ( newData, variables ) => {
			queryClient.setQueryData(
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
