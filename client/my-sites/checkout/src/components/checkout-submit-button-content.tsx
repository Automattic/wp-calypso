import { MaterialIcon } from '@automattic/components';
import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { formatCurrency } from '@automattic/number-formatters';
import { useShoppingCart } from '@automattic/shopping-cart';
import { styled } from '@automattic/wpcom-checkout';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { usePayFlash } from './checkout-redesign/flash';
import { useCheckoutRedesignIdeas } from './checkout-redesign/ideas-context';
import { useIsTaxPending } from './checkout-redesign/use-form-tax-location';
import type { ReactNode } from 'react';

const CreditCardPayButtonWrapper = styled.span`
	display: inline-flex;
	align-items: flex-end;
`;

const StyledMaterialIcon = styled( MaterialIcon )`
	fill: ${ ( { theme } ) => theme.colors.surface };
	margin-right: 0.7em;

	.rtl & {
		margin-right: 0;
		margin-left: 0.7em;
	}
`;

/**
 * The interior of the main submit button in checkout for most payment methods.
 * Payment methods which have a special button (eg: PayPal, Google Pay, Apple
 * Pay) will not use this. See each payment method to be sure how it works.
 *
 * There are also checkout-like forms (eg: "add credit card") which do not use
 * this because they want their submit button to render something different.
 */
export function CheckoutSubmitButtonContent( { last4 }: { last4?: string } = {} ) {
	const { __, _x } = useI18n();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const isPurchaseFree = responseCart.total_cost_integer === 0;
	const { formStatus } = useFormStatus();
	const { hasTotalOnPay } = useCheckoutRedesignIdeas();
	const payFlash = usePayFlash( responseCart.total_cost_integer );

	if ( formStatus === FormStatus.SUBMITTING ) {
		return <span>{ __( 'Processing…' ) }</span>;
	}

	if ( formStatus !== FormStatus.READY ) {
		return <span>{ __( 'Please wait…' ) }</span>;
	}

	const payNowLabel = last4
		? sprintf(
				/* translators: %s is the masked saved card number, e.g. "**** 3220" */
				__( 'Pay with %s' ),
				/* translators: %s is the last 4 digits of the credit card number */
				sprintf( _x( '**** %s', 'Masked credit card number' ), last4 )
			)
		: __( 'Pay now' );

	if ( isPurchaseFree ) {
		return <CreditCardPayButtonWrapper>{ __( 'Complete Checkout' ) }</CreditCardPayButtonWrapper>;
	}

	if ( hasTotalOnPay ) {
		return <PayTotalLabel payFlash={ payFlash } />;
	}

	return (
		<CreditCardPayButtonWrapper>
			<StyledMaterialIcon icon="credit_card" />
			{ payNowLabel }
		</CreditCardPayButtonWrapper>
	);
}

/**
 * Pay with what it charges, once the total includes tax for the address in
 * the form. Until then, Pay alone: the total may still change.
 */
function PayTotalLabel( { payFlash }: { payFlash: ReactNode } ) {
	const { __ } = useI18n();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { isOnePage } = useCheckoutRedesignIdeas();
	const isTaxPending = useIsTaxPending();

	// On one page Pay is pressed before the details are checked; elsewhere
	// it's only reached after, so the total is already the one to pay.
	if ( isOnePage && isTaxPending ) {
		return <span>{ __( 'Pay now' ) }</span>;
	}

	return (
		<span>
			{ payFlash }
			{ sprintf(
				/* translators: %s is the amount to pay, e.g. "$48.00" */
				__( 'Pay %s now' ),
				formatCurrency( responseCart.total_cost_integer, responseCart.currency, {
					isSmallestUnit: true,
				} )
			) }
		</span>
	);
}
