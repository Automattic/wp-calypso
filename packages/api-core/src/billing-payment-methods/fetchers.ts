import { wpcom } from '../wpcom-fetcher';
import type {
	PaymentMethodRequestType,
	PaymentMethodTaxInfoResponse,
	StoredPaymentMethod,
} from './types';

export async function fetchUserPaymentMethods(
	type: PaymentMethodRequestType,
	expired: boolean
): Promise< StoredPaymentMethod[] > {
	return await wpcom.req.get( '/me/payment-methods', {
		type,
		expired: expired ? 'include' : 'exclude',
		apiVersion: '1.2',
	} );
}

export async function fetchPaymentMethodTaxInfo(
	paymentMethodId: string
): Promise< PaymentMethodTaxInfoResponse > {
	return await wpcom.req.get( `/me/payment-methods/${ paymentMethodId }/tax-location` );
}

export async function fetchAllowedPaymentMethods(): Promise< string[] > {
	return await wpcom.req.get( '/me/allowed-payment-methods' );
}
