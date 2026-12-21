import { confirmStripeSetupIntentAndAttachCard } from '@automattic/calypso-stripe';
import { makeSuccessResponse, makeErrorResponse } from '@automattic/composite-checkout';
import { CartKey } from '@automattic/shopping-cart';
import { ManagedContactDetails } from '@automattic/wpcom-checkout';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import wp from 'calypso/lib/wp';
import { getTaxValidationResult } from 'calypso/my-sites/checkout/src/lib/contact-validation';
import { updateCreditCard, saveCreditCard } from './stored-payment-method-api';
import type { Purchase } from '@automattic/api-core';
import type {
	StripeSetupIntentId,
	StripeConfiguration,
	StripeSetupIntent,
} from '@automattic/calypso-stripe';
import type { PaymentProcessorResponse } from '@automattic/composite-checkout';
import type { Stripe, StripeCardNumberElement } from '@stripe/stripe-js';
import type { LocalizeProps } from 'i18n-calypso';

/**
 * Call our endpoint to create the Stripe Setup Intent to later be confirmed by
 * `confirmStripeSetupIntentAndAttachCard()`.
 *
 * NOTE: if countryCode is not provided, geolocation will be used to determine
 * which Stripe account to use to create the Payment Method.
 * The cartKey is optional and is only used in the Checkout flow to create
 * the SetupIntent using information from the cart - for special cases like
 * Indian Payments Methods with e-mandates.
 */
async function createStripeSetupIntent(
	countryCode?: string,
	cartKey?: CartKey
): Promise< StripeSetupIntentId > {
	const configuration = await wp.req.post( '/me/stripe-setup-intent', {
		country: countryCode,
		cart_key: cartKey,
	} );
	const intentId: string | undefined =
		configuration?.setup_intent_id && typeof configuration.setup_intent_id === 'string'
			? configuration.setup_intent_id
			: undefined;
	if ( ! intentId ) {
		throw new Error(
			'Error loading new payment method intent. Received invalid data from the server.'
		);
	}
	return intentId;
}

export async function assignNewCardProcessor(
	{
		purchase,
		translate,
		stripe,
		stripeConfiguration,
		cardNumberElement,
		eventSource,
		cartKey,
	}: {
		purchase: Purchase | undefined;
		translate: LocalizeProps[ 'translate' ];
		stripe: Stripe | null;
		stripeConfiguration: StripeConfiguration | null;
		cardNumberElement: StripeCardNumberElement | undefined;
		eventSource?: string;
		cartKey?: CartKey;
	},
	submitData: unknown
): Promise< PaymentProcessorResponse > {
	try {
		if ( ! isNewCardDataValid( submitData ) ) {
			throw new Error( 'Credit Card data is invalid' );
		}
		if ( ! stripe || ! stripeConfiguration ) {
			throw new Error( 'Cannot assign payment method if Stripe is not loaded' );
		}
		if ( ! cardNumberElement ) {
			throw new Error( 'Cannot assign payment method if there is no card number' );
		}

		const {
			name,
			countryCode,
			postalCode,
			state,
			city,
			organization,
			address,
			useForAllSubscriptions,
			useForBusiness,
		} = submitData;

		const contactInfo: ManagedContactDetails = {
			countryCode: {
				value: countryCode,
				isTouched: true,
				errors: [],
			},
			postalCode: {
				value: postalCode ?? '',
				isTouched: true,
				errors: [],
			},
		};
		if ( state ) {
			contactInfo.state = {
				value: state,
				isTouched: true,
				errors: [],
			};
		}
		if ( city ) {
			contactInfo.city = {
				value: city,
				isTouched: true,
				errors: [],
			};
		}
		if ( organization ) {
			contactInfo.organization = {
				value: organization,
				isTouched: true,
				errors: [],
			};
		}
		if ( address ) {
			contactInfo.address1 = {
				value: address,
				isTouched: true,
				errors: [],
			};
		}
		const contactValidationResponse = await getTaxValidationResult( contactInfo );
		if ( ! contactValidationResponse.success ) {
			const errorMessage =
				contactValidationResponse.messages_simple.length > 0
					? contactValidationResponse.messages_simple[ 0 ]
					: 'Unknown error validating location information';
			throw new Error( errorMessage );
		}

		recordFormSubmitEvent( { purchase, useForAllSubscriptions } );

		// @todo: we should pass the countryCode to createStripeSetupIntent,
		// but since `prepareAndConfirmStripeSetupIntent()` uses the `stripe`
		// object created by `StripeHookProvider`, that object must also be
		// created with the same countryCode, and right now it is not.
		const stripeSetupIntentId = await createStripeSetupIntent( undefined, cartKey );
		const formFieldValues = {
			country: countryCode,
			postal_code: postalCode ?? '',
			name: name ?? '',
		};
		const tokenResponse = await prepareAndConfirmStripeSetupIntent(
			formFieldValues,
			stripe,
			cardNumberElement,
			stripeSetupIntentId
		);
		const token = tokenResponse.payment_method;
		const setupKey = tokenResponse.id;
		if ( ! token ) {
			throw new Error( String( translate( 'Failed to add card.' ) ) );
		}

		if ( purchase ) {
			const result = await updateCreditCard( {
				purchase,
				token: String( token ),
				stripeConfiguration,
				useForAllSubscriptions: Boolean( useForAllSubscriptions ),
				eventSource,
				postalCode,
				countryCode,
				state,
				city,
				organization,
				address,
				setupKey,
			} );

			return makeSuccessResponse( result );
		}

		const result = await saveCreditCard( {
			token: String( token ),
			stripeConfiguration,
			useForAllSubscriptions: Boolean( useForAllSubscriptions ),
			useForBusiness,
			eventSource,
			postalCode,
			countryCode,
			state,
			city,
			organization,
			address,
			setupKey,
		} );

		return makeSuccessResponse( result );
	} catch ( error ) {
		return makeErrorResponse( ( error as Error ).message );
	}
}

async function prepareAndConfirmStripeSetupIntent(
	{
		name,
		country,
		postal_code,
	}: {
		name: string;
		country: string;
		postal_code: string | number;
	},
	stripe: Stripe,
	cardNumberElement: StripeCardNumberElement,
	setupIntentId: StripeSetupIntentId
): Promise< StripeSetupIntent > {
	const paymentDetailsForStripe = {
		name,
		address: {
			country,
			postal_code,
		},
	};
	return confirmStripeSetupIntentAndAttachCard(
		stripe,
		cardNumberElement,
		setupIntentId,
		paymentDetailsForStripe
	);
}

function isNewCardDataValid( data: unknown ): data is NewCardSubmitData {
	const newCardData = data as NewCardSubmitData;
	return newCardData.countryCode !== undefined;
}

interface NewCardSubmitData {
	name?: string;
	countryCode: string;
	postalCode?: string;
	state?: string;
	city?: string;
	organization?: string;
	address?: string;
	useForAllSubscriptions: boolean;
	useForBusiness?: boolean;
}

function recordFormSubmitEvent( {
	purchase,
	useForAllSubscriptions,
}: {
	purchase?: Purchase;
	useForAllSubscriptions?: boolean;
} ) {
	if ( purchase?.product_slug ) {
		recordTracksEvent( 'calypso_purchases_credit_card_form_submit', {
			product_slug: purchase.product_slug,
			use_for_all_subs: String( useForAllSubscriptions ),
		} );
		return;
	}
	recordTracksEvent( 'calypso_add_credit_card_form_submit', {
		use_for_all_subs: String( useForAllSubscriptions ),
	} );
}
