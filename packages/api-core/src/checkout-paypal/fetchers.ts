import { wpcom } from '../wpcom-fetcher';
import type { PayPalConfigurationResponse } from './types';

export async function fetchPayPalConfiguration(): Promise< PayPalConfigurationResponse > {
	return await wpcom.req.get( '/me/paypal-configuration' );
}
