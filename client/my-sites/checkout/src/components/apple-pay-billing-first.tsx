import {
	Button,
	FormStatus,
	useAllPaymentMethods,
	useFormStatus,
	useProcessPayment,
	useTransactionStatus,
} from '@automattic/composite-checkout';
import { formatCurrency } from '@automattic/number-formatters';
import { useShoppingCart } from '@automattic/shopping-cart';
import { getCountryPostalCodeSupport, getCountryTaxRequirements } from '@automattic/wpcom-checkout';
import styled from '@emotion/styled';
import { Elements, ExpressCheckoutElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import debugFactory from 'debug';
import { useState } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useCheckoutCartKey } from '../hooks/use-checkout-host';
import { getApplePayFlow } from '../lib/apple-pay-flow';
import {
	contactDetailsActions,
	contactDetailsStore,
	vatDetailsInFormStore,
} from '../lib/checkout-stores';
import { getCartLocationFromContactDetails } from '../lib/update-cart-contact-details-for-checkout';
import { useValueStore } from '../lib/value-store';
import type { StripeConfiguration } from '@automattic/calypso-stripe';
import type { CountryListItem } from '@automattic/wpcom-checkout';
import type {
	Stripe,
	StripeExpressCheckoutElementConfirmEvent,
	StripeExpressCheckoutElementOptions,
} from '@stripe/stripe-js';

const debug = debugFactory( 'calypso:checkout:apple-pay-billing-first' );

const EXPRESS_CHECKOUT_OPTIONS: StripeExpressCheckoutElementOptions = {
	billingAddressRequired: true,
	paymentMethods: {
		applePay: 'always',
		googlePay: 'never',
		link: 'never',
		amazonPay: 'never',
		paypal: 'never',
		klarna: 'never',
	},
};

const Wrapper = styled.div`
	margin-bottom: 24px;

	iframe {
		max-width: none;
	}
`;

type Authorization = { paymentMethodId: string; name: string };

type Props = {
	stripe: Stripe;
	stripeConfiguration: StripeConfiguration;
	countriesList: CountryListItem[];
};

function ApplePayBillingFirstContent( {
	stripeConfiguration,
	countriesList,
	amountBeforeTax,
}: Omit< Props, 'stripe' > & { amountBeforeTax: number } ) {
	const { __ } = useI18n();
	const stripe = useStripe();
	const elements = useElements();
	const cartKey = useCheckoutCartKey();
	const { responseCart, updateLocation } = useShoppingCart( cartKey );
	const { formStatus } = useFormStatus();
	const { setTransactionError } = useTransactionStatus();
	const processPayment = useProcessPayment( 'apple-pay' );
	const vatDetails = useValueStore( vatDetailsInFormStore );
	const [ isAvailable, setIsAvailable ] = useState( false );
	const [ authorization, setAuthorization ] = useState< Authorization | null >( null );

	const showError = ( message?: string ) =>
		setTransactionError(
			message ?? __( "Sorry, we couldn't process your payment. Please try again later." )
		);

	// Creating the payment method closes the Apple Pay sheet without charging;
	// nothing is charged until the buyer confirms the total that includes tax.
	const handleAuthorize = async ( event: StripeExpressCheckoutElementConfirmEvent ) => {
		if ( ! stripe || ! elements ) {
			event.paymentFailed( { reason: 'fail' } );
			return;
		}
		const { error: submitError } = await elements.submit();
		if ( submitError ) {
			event.paymentFailed( { reason: 'fail', message: submitError.message } );
			return;
		}
		const { paymentMethod, error } = await stripe.createPaymentMethod( { elements } );
		if ( error ) {
			showError( error.message );
			return;
		}

		const address = event.billingDetails?.address ?? paymentMethod.billing_details.address;
		// Which parts Apple Pay sends is what this test is meant to find out.
		recordTracksEvent( 'calypso_checkout_apple_pay_billing_first_authorized', {
			has_country: Boolean( address?.country ),
			has_postal_code: Boolean( address?.postal_code ),
			has_state: Boolean( address?.state ),
			has_city: Boolean( address?.city ),
			has_address: Boolean( address?.line1 ),
		} );

		const incompleteMessage = __(
			"Apple Pay didn't share your whole billing address. Please complete your billing information below."
		);
		const country = address?.country;
		if ( ! country ) {
			showError( incompleteMessage );
			return;
		}
		contactDetailsActions.updateDomainContactFields( {
			countryCode: country,
			postalCode: address.postal_code ?? '',
			state: address.state ?? '',
			city: address.city ?? '',
			address1: address.line1 ?? '',
		} );

		const location = getCartLocationFromContactDetails(
			countriesList,
			responseCart,
			contactDetailsStore.get(),
			vatDetails
		);
		const requirements = getCountryTaxRequirements( countriesList, country );
		if (
			! location ||
			( getCountryPostalCodeSupport( countriesList, country ) && ! location.postalCode ) ||
			( requirements.subdivision && ! location.subdivisionCode ) ||
			( requirements.city && ! location.city ) ||
			( requirements.address && ! location.address )
		) {
			showError( incompleteMessage );
			return;
		}

		try {
			await updateLocation( location );
		} catch ( updateError ) {
			debug( 'updating the tax location failed', updateError );
			showError();
			return;
		}
		setAuthorization( {
			paymentMethodId: paymentMethod.id,
			name: event.billingDetails?.name ?? paymentMethod.billing_details.name ?? '',
		} );
	};

	const handlePay = async () => {
		if ( ! authorization || ! stripe ) {
			return;
		}
		// An Apple Pay payment method can't be counted on to work twice, so a
		// failed payment starts again from the Apple Pay button.
		setAuthorization( null );
		recordTracksEvent( 'calypso_checkout_apple_pay_billing_first_confirmed' );
		try {
			await processPayment( {
				stripe,
				stripeConfiguration,
				paymentMethodToken: authorization.paymentMethodId,
				name: authorization.name,
				applePayFlow: getApplePayFlow(),
			} );
		} catch ( error ) {
			debug( 'processing the payment failed', error );
			showError();
		}
	};

	const isReady = formStatus === FormStatus.READY;

	return (
		<>
			{ authorization && (
				<Wrapper>
					<p>{ __( 'You have not been charged yet. Check your total with tax, then pay.' ) }</p>
					<Button buttonType="primary" fullWidth disabled={ ! isReady } onClick={ handlePay }>
						{ sprintf(
							/* translators: %s is the total to pay, including tax. */
							__( 'Pay %s' ),
							formatCurrency( responseCart.total_cost_integer, responseCart.currency, {
								isSmallestUnit: true,
							} )
						) }
					</Button>
					<Button buttonType="text-button" onClick={ () => setAuthorization( null ) }>
						{ __( 'Cancel' ) }
					</Button>
				</Wrapper>
			) }
			{ /* The element has to stay mounted to report whether Apple Pay is available. */ }
			<Wrapper hidden={ ! isAvailable || Boolean( authorization ) || ! isReady }>
				<p>{ __( 'Pay with Apple Pay. You will confirm the total with tax before paying.' ) }</p>
				<ExpressCheckoutElement
					options={ EXPRESS_CHECKOUT_OPTIONS }
					onReady={ ( { availablePaymentMethods } ) =>
						setIsAvailable( Boolean( availablePaymentMethods?.applePay ) )
					}
					onAvailablePaymentMethodsChange={ ( { paymentMethods } ) =>
						setIsAvailable( Boolean( paymentMethods?.applePay?.available ) )
					}
					onLoadError={ () => setIsAvailable( false ) }
					onClick={ ( event ) =>
						event.resolve( {
							lineItems: [ { name: __( 'Total before tax' ), amount: amountBeforeTax } ],
						} )
					}
					onConfirm={ handleAuthorize }
				/>
			</Wrapper>
		</>
	);
}

/**
 * A test of taking the billing address from Apple Pay instead of asking for it
 * first: the Apple Pay sheet shows the total before tax, and the buyer confirms
 * the total with tax back in checkout.
 */
export default function ApplePayBillingFirst( props: Props ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const vatDetails = useValueStore( vatDetailsInFormStore );
	const isApplePayAllowed = useAllPaymentMethods().some( ( { id } ) => id === 'apple-pay' );
	const amountBeforeTax = responseCart.total_cost_integer - responseCart.total_tax_integer;

	// A VAT ID sets the tax location itself, which a wallet address would fight.
	if ( ! isApplePayAllowed || amountBeforeTax <= 0 || vatDetails.id ) {
		return null;
	}

	return (
		<Elements
			key={ props.stripeConfiguration.public_key }
			stripe={ props.stripe }
			options={ {
				mode: 'payment',
				setupFutureUsage: 'off_session',
				paymentMethodCreation: 'manual',
				paymentMethodTypes: [ 'card' ],
				amount: amountBeforeTax,
				currency: responseCart.currency.toLowerCase(),
			} }
		>
			<ApplePayBillingFirstContent { ...props } amountBeforeTax={ amountBeforeTax } />
		</Elements>
	);
}
