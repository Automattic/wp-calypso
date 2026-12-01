import {
	Button,
	FormStatus,
	PAYMENT_METHOD_STEP_ID,
	useFormStatus,
	useNextIncompleteStepId,
	usePaymentMethodId,
} from '@automattic/composite-checkout';
import { useShoppingCart } from '@automattic/shopping-cart';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useSyncExternalStore } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { useContactDetails } from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

/**
 * Methods whose own button opens a payment sheet straight away, with the total
 * as it stands. Checkout's steps only show them once the details are complete,
 * so the total includes tax. PayPal isn't one: its order is made only after
 * pressing its button has checked the details, so it never waits.
 */
const SHEET_METHOD_IDS = [ 'apple-pay', 'google-pay', 'stripe-wallet' ];

/**
 * One page (Variant 1): a payment method's own button shows straight away.
 * Pressing it checks the details first, as Pay does. A wallet sheet waits only
 * while the address in the form isn't the one the cart's tax comes from: then
 * Pay is "Continue", which checks the details and brings the tax up to date,
 * so the sheet never opens on an old total.
 */
export function WalletDetailsFirst( {
	store,
	children,
}: {
	store: CheckoutStepGroupStore;
	children: ReactNode;
} ) {
	const translate = useTranslate();
	const [ methodId ] = usePaymentMethodId();
	const nextIncompleteStepId = useNextIncompleteStepId();
	const { formStatus } = useFormStatus();
	// The open step, from the store: Edit reopens the details without marking
	// them incomplete, and checkout's steps hide wallets until they're done again.
	const subscribe = useCallback(
		( onChange: () => void ) => store.subscription.subscribe( onChange ),
		[ store ]
	);
	const activeStepNumber = useSyncExternalStore( subscribe, () => store.state.activeStepNumber );
	const paymentStepNumber = store.actions.getStepNumberFromId( PAYMENT_METHOD_STEP_ID );
	const isEditingEarlierStep =
		activeStepNumber > 0 && !! paymentStepNumber && activeStepNumber < paymentStepNumber;
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const contactDetails = useContactDetails();
	const taxLocation = responseCart.tax?.location;
	const isTaxFromThisAddress =
		!! taxLocation?.country_code &&
		taxLocation.country_code === contactDetails.countryCode?.value &&
		( taxLocation.postal_code ?? '' ).trim().toUpperCase() ===
			( contactDetails.postalCode?.value ?? '' ).trim().toUpperCase();
	const isWaitingForDetails =
		!! methodId &&
		SHEET_METHOD_IDS.includes( methodId ) &&
		! isTaxFromThisAddress &&
		( isEditingEarlierStep ||
			( !! nextIncompleteStepId && nextIncompleteStepId !== PAYMENT_METHOD_STEP_ID ) );

	if ( ! isWaitingForDetails ) {
		return <>{ children }</>;
	}

	return (
		<div className="checkout-steps__submit-button-wrapper">
			<Button
				type="button"
				buttonType="primary"
				fullWidth
				disabled={ formStatus !== FormStatus.READY }
				isBusy={ formStatus === FormStatus.VALIDATING }
				onClick={ () => store.actions.makeStepActive( PAYMENT_METHOD_STEP_ID ) }
			>
				{ translate( 'Continue' ) }
			</Button>
		</div>
	);
}
