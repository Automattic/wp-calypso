import { normalizePurchase } from '../billing-purchase/fetchers';
import { wpcom } from '../wpcom-fetcher';
import type {
	CreatePayPalAgreementParams,
	SaveCreditCardParams,
	StoredPaymentMethod,
} from './types';
import type { Purchase } from '../billing-purchase/types';

export async function setPaymentMethodBackup(
	paymentMethodId: string,
	useAsBackup: boolean
): Promise< void > {
	return await wpcom.req.post( {
		path: `/me/payment-methods/${ paymentMethodId }/is-backup`,
		body: { is_backup: useAsBackup },
	} );
}

export async function requestPaymentMethodDeletion( paymentMethodId: string ) {
	return await wpcom.req.post( { path: `/me/stored-cards/${ paymentMethodId }/delete` } );
}

interface TaxInfoForServer {
	tax_postal_code?: string;
	tax_country_code?: string;
	tax_subdivision_code?: string;
	tax_city?: string;
	tax_organization?: string;
	tax_address?: string;
	tax_is_for_business?: boolean;
}

function transformPaymentMethodTaxInfoForEndpoint(
	paymentMethodTaxInfo: StoredPaymentMethod[ 'tax_location' ]
): TaxInfoForServer {
	return {
		tax_postal_code: paymentMethodTaxInfo?.postal_code,
		tax_country_code: paymentMethodTaxInfo?.country_code,
		tax_subdivision_code: paymentMethodTaxInfo?.subdivision_code,
		tax_city: paymentMethodTaxInfo?.city,
		tax_organization: paymentMethodTaxInfo?.organization,
		tax_address: paymentMethodTaxInfo?.address,
		// Left undefined when no declaration has been made, which the endpoint
		// reads as "leave any stored declaration alone" rather than "clear it".
		tax_is_for_business: paymentMethodTaxInfo?.is_for_business,
	};
}

export async function setPaymentMethodTaxInfo(
	paymentMethodId: string,
	taxInfo: StoredPaymentMethod[ 'tax_location' ]
): Promise< void > {
	return await wpcom.req.post( {
		path: `/me/payment-methods/${ paymentMethodId }/tax-location`,
		body: transformPaymentMethodTaxInfoForEndpoint( taxInfo ),
	} );
}

export async function saveCreditCard(
	params: SaveCreditCardParams
): Promise< StoredPaymentMethod > {
	return await wpcom.req.post( {
		path: '/me/stored-cards',
		apiVersion: '1.1',
		body: {
			payment_key: params.paymentKey,
			use_for_existing: params.useForExisting,
			payment_partner: params.paymentPartner,
			paygate_token: params.paygateToken,
			postal_code: params.postalCode ?? '',
			country_code: params.countryCode,
			tax_subdivision_code: params.taxSubdivisionCode,
			tax_city: params.taxCity,
			tax_organization: params.taxOrganization,
			tax_address: params.taxAddress,
			tax_is_for_business: params.taxIsForBusiness ?? '',
			setup_key: params.setupKey,
		},
	} );
}

export async function createPayPalAgreement(
	params: CreatePayPalAgreementParams
): Promise< string > {
	return await wpcom.req.post( {
		path: '/payment-methods/create-paypal-agreement',
		apiVersion: '1',
		body: {
			subscription_id: params.subscriptionId,
			success_url: params.successUrl,
			cancel_url: params.cancelUrl,
			tax_postal_code: params.taxPostalCode,
			tax_country_code: params.taxCountryCode,
			tax_address: params.taxAddress,
			tax_organization: params.taxOrganization,
			tax_city: params.taxCity,
			tax_subdivision_code: params.taxSubdivisionCode,
		},
	} );
}

export interface UpdateCreditCardParams {
	purchaseId: number;
	paymentPartner?: string;
	paygateToken?: string;
	useForExisting?: boolean;
	eventSource?: string;
	postalCode?: string;
	countryCode?: string;
	taxSubdivisionCode?: string;
	taxCity?: string;
	taxOrganization?: string;
	taxAddress?: string;
	taxIsForBusiness?: boolean;
	setupKey?: string;
}

export interface AssignPaymentMethodParams {
	subscriptionId: string;
	storedDetailsId: string;
}

export async function updateCreditCard(
	params: UpdateCreditCardParams
): Promise< { success: boolean; upgrade: Purchase } > {
	const data = await wpcom.req.post( {
		path: `/upgrades/${ params.purchaseId }/update-credit-card`,
		apiVersion: '1.2',
		body: {
			payment_partner: params.paymentPartner,
			paygate_token: params.paygateToken,
			use_for_existing: params.useForExisting,
			event_source: params.eventSource,
			postal_code: params.postalCode,
			country_code: params.countryCode,
			tax_subdivision_code: params.taxSubdivisionCode,
			tax_city: params.taxCity,
			tax_organization: params.taxOrganization,
			tax_address: params.taxAddress,
			tax_is_for_business: params.taxIsForBusiness ?? '',
			setup_key: params.setupKey,
		},
	} );
	return {
		success: data.success,
		upgrade: normalizePurchase( data.upgrade ),
	};
}

export async function assignPaymentMethod(
	params: AssignPaymentMethodParams
): Promise< { success: boolean; upgrade: Purchase } > {
	const data = await wpcom.req.post( {
		path: `/upgrades/${ params.subscriptionId }/assign-payment-method`,
		apiVersion: '1.2',
		body: {
			stored_details_id: params.storedDetailsId,
		},
	} );
	return {
		success: data.payment_method_changed,
		upgrade: normalizePurchase( data.upgrade ),
	};
}
