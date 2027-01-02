import { getSiteSubscriptionsQueryKey } from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { translate } from 'i18n-calypso';
import { callApi } from '../helpers';
import { useCacheKey, useIsLoggedIn } from '../hooks';
import { postSubscriptionsQueryKeyPrefix } from '../queries/use-post-subscriptions-query';
import type {
	SubscriptionManagerUserSettings,
	SubscriptionManagerUserSettingsUpdate,
	EmailSettingsAPIResponse,
} from '../types';

type MutationContext = {
	previousSettings: SubscriptionManagerUserSettings;
};

const useUserSettingsMutation = () => {
	const { isLoggedIn } = useIsLoggedIn();
	const queryClient = useQueryClient();
	const emailSettingsCacheKey = useCacheKey( [ 'read', 'email-settings' ] );
	return useMutation<
		SubscriptionManagerUserSettings,
		Error,
		SubscriptionManagerUserSettingsUpdate
	>( {
		mutationFn: async ( data: SubscriptionManagerUserSettingsUpdate ) => {
			const { settings } = await callApi< EmailSettingsAPIResponse >( {
				path: '/read/email-settings',
				method: 'POST',
				body: data,
				isLoggedIn,
			} );
			if ( settings.errors ) {
				if ( settings.errors.invalid_input ) {
					throw new Error( settings.errors.invalid_input.join( ', ' ) );
				} else {
					throw new Error(
						translate( 'Something went wrong.', {
							context: 'Something went wrong will saving the user settings',
						} ) as string
					);
				}
			}
			return settings;
		},
		onMutate: async ( data ) => {
			await queryClient.cancelQueries( { queryKey: emailSettingsCacheKey } );
			const previousSettings =
				queryClient.getQueryData< SubscriptionManagerUserSettings >( emailSettingsCacheKey );

			// Commands to the API, not settings: cached, the next save would send them again.
			const { switch_current_subscriptions, block_all_emails, ...settings } = data;

			queryClient.setQueryData< SubscriptionManagerUserSettings >( emailSettingsCacheKey, {
				...previousSettings,
				...settings,
				...( block_all_emails !== undefined && { blocked: block_all_emails } ),
			} );
			return { previousSettings: previousSettings };
		},
		onError: ( error, variables, context ) => {
			// For some reason the TypeScript compiler doesn't like the `context` parameter in this mutation
			// That's why we're using the `as MutationContext` cast here
			if ( ( context as MutationContext )?.previousSettings ) {
				queryClient.setQueryData< SubscriptionManagerUserSettings >(
					emailSettingsCacheKey,
					( context as MutationContext ).previousSettings
				);
			}
		},
		onSettled: ( _settings, _error, data ) => {
			if ( data.switch_current_subscriptions ) {
				queryClient.invalidateQueries( { queryKey: getSiteSubscriptionsQueryKey() } );
				queryClient.invalidateQueries( { queryKey: postSubscriptionsQueryKeyPrefix } );
				queryClient.invalidateQueries( { queryKey: [ 'read', 'site-subscription-details' ] } );
			}

			// pass in a more minimal key, everything to the right will be invalidated
			return queryClient.invalidateQueries( {
				queryKey: [ 'read', 'email-settings' ],
			} );
		},
	} );
};

export default useUserSettingsMutation;
