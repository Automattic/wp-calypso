import { fetchReadEmailSettings, updateReadEmailSettings } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userSettingsQuery } from './account-settings';
import { queryClient } from './query-client';
import { getSiteSubscriptionsQueryKey } from './reader-follows';

export const readEmailSettingsQuery = () =>
	queryOptions( {
		queryKey: [ 'read', 'email-settings' ],
		queryFn: fetchReadEmailSettings,
		meta: { persist: false },
	} );

export const readEmailSettingsMutation = () =>
	mutationOptions( {
		meta: { statId: 'read-email-settings-update' },
		// Each save writes the block back as it found it, so two at once could undo a new block.
		scope: { id: 'read-email-settings' },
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
		onError: () => {
			// A failed update can still have saved part of the change, so load what was kept.
			queryClient.invalidateQueries( readEmailSettingsQuery() );
			queryClient.invalidateQueries( userSettingsQuery() );
			queryClient.invalidateQueries( { queryKey: getSiteSubscriptionsQueryKey() } );
		},
	} );
