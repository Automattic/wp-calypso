import { createStripeSetupIntent, fetchStripeConfiguration } from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type { CreateSetupIntentParams } from '@automattic/api-core';

export const stripeConfigurationQuery = ( requestArgs?: {
	country?: string;
	payment_partner?: string;
} ) =>
	queryOptions( {
		queryKey: [ 'me', 'stripe-configuration', requestArgs ],
		queryFn: () => fetchStripeConfiguration( requestArgs ),
	} );

export const createStripeSetupIntentMutation = () =>
	mutationOptions( {
		meta: { statId: 'stripe-intent-create' },
		mutationFn: ( params: CreateSetupIntentParams ) => createStripeSetupIntent( params ),
	} );
