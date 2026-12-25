import {
	fetchUserNotificationSettings,
	InputUserNotificationSettings,
	updateUserNotificationSettings,
	UserNotificationSettings,
} from '@automattic/api-core';
import { queryOptions, mutationOptions } from '@tanstack/react-query';
import { mergeSettings } from './account-notification-settings-helper';
import { queryClient } from './query-client';

export const userNotificationsSettingsQuery = () =>
	queryOptions( {
		queryKey: [ 'me', 'notifications', 'settings' ],
		queryFn: fetchUserNotificationSettings,
	} );

export interface Variables {
	data: InputUserNotificationSettings;
	applyToAll?: boolean;
	/**
	 * The name of the setting that changed, for the caller's snackbar. The request
	 * doesn't send it.
	 */
	settingName?: string;
}

export const userNotificationsSettingsMutation = () =>
	mutationOptions< UserNotificationSettings, Error, Variables >( {
		meta: { statId: 'user-notifs-settings-update' },
		mutationFn: ( newData: Variables ) =>
			updateUserNotificationSettings( newData.data, newData.applyToAll ),
		mutationKey: [ 'me', 'notifications', 'settings' ],
		onMutate: async ( variables ) => {
			const previousData = queryClient.getQueryData( userNotificationsSettingsQuery().queryKey );
			if ( ! previousData ) {
				return { previousData };
			}

			queryClient.setQueryData(
				userNotificationsSettingsQuery().queryKey,
				mergeSettings( previousData ?? {}, variables.data )
			);
			return { previousData };
		},
		onSuccess: ( newData ) => {
			queryClient.setQueryData( userNotificationsSettingsQuery().queryKey, newData );
		},
		onError: ( _, __, context ) => {
			const { previousData } = context as { previousData: UserNotificationSettings };
			if ( previousData ) {
				queryClient.setQueryData( userNotificationsSettingsQuery().queryKey, previousData );
			}
		},
	} );
