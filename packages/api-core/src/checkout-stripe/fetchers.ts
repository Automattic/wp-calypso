import { wpcom } from '../wpcom-fetcher';
import type { StripeConfiguration } from './types';

export async function fetchStripeConfiguration( requestArgs?: {
	country?: string;
	payment_partner?: string;
} ): Promise< StripeConfiguration > {
	return await wpcom.req.get( '/me/stripe-configuration', requestArgs );
}
