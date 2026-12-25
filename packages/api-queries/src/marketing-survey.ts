import {
	submitA4AFeedbackSurvey,
	submitMarketingSurvey,
	UserPreferences,
	updatePreferences,
} from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { rawUserPreferencesQuery } from './account-preferences';
import { queryClient } from './query-client';

export const marketingSurveyMutation = () =>
	mutationOptions( {
		meta: { statId: 'marketing-survey-submit' },
		mutationFn: submitMarketingSurvey,
	} );

export const a4aFeedbackSurveyMutation = () =>
	mutationOptions( {
		meta: { statId: 'a4a-feedback-survey-submit' },
		mutationFn: submitA4AFeedbackSurvey,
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
