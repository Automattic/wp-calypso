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
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

/**
 * Methods whose own button opens a payment sheet straight away, with the total
 * as it stands. Checkout's steps only show them once the details are complete,
 * so the total includes tax.
 */
const SHEET_METHOD_IDS = [ 'apple-pay', 'google-pay', 'stripe-wallet', 'paypal-js' ];

/**
 * One page (Variant 1) keeps that order: while a wallet is chosen and the
 * details before payment aren't complete, Pay is "Continue", which checks
 * them (as each step's Continue does). Then the wallet's own button shows.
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
	const isWaitingForDetails =
		!! methodId &&
		SHEET_METHOD_IDS.includes( methodId ) &&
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
