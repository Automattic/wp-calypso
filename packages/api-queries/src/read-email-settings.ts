import { fetchReadEmailSettings, updateReadEmailSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userSettingsQuery } from './me-settings';
import { queryClient } from './query-client';
import { getSiteSubscriptionsQueryKey } from './read-follows';

export const readEmailSettingsQuery = () =>
	queryOptions( {
		queryKey: [ 'read', 'email-settings' ],
		queryFn: fetchReadEmailSettings,
		meta: { persist: false },
	} );

export const readEmailSettingsMutation = () =>
	mutationOptions( {
		meta: { statId: 'read-email-settings-update' },
		mutationFn: updateReadEmailSettings,
		onSuccess: ( newData ) => {
			const { blocked } = newData;

			queryClient.setQueryData(
				readEmailSettingsQuery().queryKey,
				( oldData ) => oldData && { ...oldData, ...newData }
			);

			if ( blocked !== undefined ) {
				queryClient.setQueryData(
					userSettingsQuery().queryKey,
					( oldData ) => oldData && { ...oldData, subscription_delivery_email_blocked: blocked }
				);
			}

			queryClient.invalidateQueries( { queryKey: getSiteSubscriptionsQueryKey() } );
		},
	} );
