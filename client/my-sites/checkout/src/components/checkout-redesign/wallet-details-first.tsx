import {
	Button,
	FormStatus,
	PAYMENT_METHOD_STEP_ID,
	useFormStatus,
	useNextIncompleteStepId,
	usePaymentMethodId,
} from '@automattic/composite-checkout';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useSyncExternalStore } from 'react';
import { useIsTaxPending } from './use-form-tax-location';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

/**
 * Methods whose own button opens a payment sheet straight away, with the total
 * as it stands. Checkout's steps only show them once the details are complete,
 * so the total includes tax. PayPal isn't one: its order is made only after
 * pressing its button has checked the details, so it never waits.
 */
const SHEET_METHOD_IDS = [ 'apple-pay', 'google-pay', 'stripe-wallet' ];
const CONTACT_STEP_ID = 'contact-form';

/**
 * One page (Variant 1): a payment method's own button shows straight away.
 * Pressing it checks the details first, as Pay does. A wallet sheet reports
 * success before checkout checks anything, so it waits, as in today's
 * checkout, until the details are checked and the cart's tax comes from the
 * address in the form: until then Pay is "Continue", which checks them and
 * brings the tax up to date, so the sheet never opens on an old total.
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
	const isTaxPending = useIsTaxPending();
	const isWaitingForDetails =
		!! methodId &&
		SHEET_METHOD_IDS.includes( methodId ) &&
		( isTaxPending ||
			isEditingEarlierStep ||
			( !! nextIncompleteStepId && nextIncompleteStepId !== PAYMENT_METHOD_STEP_ID ) );

	const checkDetails = () => {
		// On one page the details stay open once checked, so a change after that
		// is checked again by their own step rather than by moving to payment.
		const contactStepNumber = store.actions.getStepNumberFromId( CONTACT_STEP_ID );
		if ( contactStepNumber && store.state.stepCompleteStatus[ contactStepNumber ] ) {
			return store.actions.getStepCompleteCallback( contactStepNumber )();
		}
		return store.actions.makeStepActive( PAYMENT_METHOD_STEP_ID );
	};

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
				onClick={ checkDetails }
			>
				{ translate( 'Continue' ) }
			</Button>
		</div>
	);
}
