import { UserPreferences, submitMarketingSurvey, updatePreferences } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { rawUserPreferencesQuery } from './account-preferences';
import { queryClient } from './query-client';

export const marketingSurveyMutation = () =>
	mutationOptions( {
		meta: { statId: 'marketing-survey-submit' },
		mutationFn: submitMarketingSurvey,
	} );

export const cancelPurchaseSurveyCompletedMutation = ( purchaseId: string | number ) => {
	const preferenceName = `cancel-purchase-survey-completed-${ purchaseId }`;
	return mutationOptions( {
		meta: { statId: 'purch-cancel-survey-complete' },
		mutationFn: () =>
			updatePreferences( {
				[ preferenceName ]: 'true',
			} as unknown as Partial< UserPreferences > ),
		onSuccess: ( newData ) => {
			queryClient.setQueryData( rawUserPreferencesQuery().queryKey, ( oldData ) =>
				oldData ? { ...oldData, ...newData } : newData
			);
		},
	} );
};
