import { isNewSiteMigrationFlow } from '@automattic/onboarding';
import { useShoppingCart, useShoppingCartManagerClient } from '@automattic/shopping-cart';
import { Button, Modal, __experimentalHStack as HStack } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useRef, useState } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import {
	useCheckoutCartKey,
	useCheckoutLeave,
	useCheckoutSignupFlow,
	useIsGiftCheckout,
	type CheckoutLeaveRequest,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';

export const useCheckoutLeaveModal = ( {
	shouldClearCartWhenLeaving = true,
}: {
	/** Whether leaving offers to empty the cart when it holds anything. */
	shouldClearCartWhenLeaving?: boolean;
} = {} ) => {
	const [ isModalVisible, setIsModalVisible ] = useState( false );
	// A ref, not state, so that leaving right away sees the step just picked.
	const stepRef = useRef< CheckoutLeaveRequest[ 'step' ] >( undefined );
	const onLeave = useCheckoutLeave();
	const cartKey = useCheckoutCartKey();
	const {
		responseCart,
		replaceProductsInCart,
		isPendingUpdate: isCartPendingUpdate,
		loadingError: cartLoadingError,
	} = useShoppingCart( cartKey );
	const hasCartFailed = Boolean( cartLoadingError );
	const isGiftCheckout = useIsGiftCheckout();
	// A site move keeps the cart without asking, so going back to plans is one click.
	const isSiteMove = isNewSiteMigrationFlow( useCheckoutSignupFlow()?.name ?? null );
	const isAwaitingGiftDetails = isGiftCheckout && ! responseCart.gift_details;
	// Used to lazily clear the siteless 'no-site'/'no-user' carts used by
	// signup steps before a site exists. /start/domain/domain-only adds the
	// domain to 'no-site' (logged-in) or 'no-user' (logged-out); if the user
	// then picks "New site" the checkout runs against the freshly-created
	// site's cart and the original siteless cart goes untouched. Emptying the
	// cart from checkout has to clear those too, or the leftover items
	// reappear when the user is redirected back to the signup origin via
	// `skippedCheckout=1`. We access these via the manager client rather than
	// `useShoppingCart()` to avoid eagerly fetching both siteless carts on
	// every checkout page load.
	const cartManagerClient = useShoppingCartManagerClient();

	const closeAndLeave = ( options?: {
		userHasClearedCart?: boolean;
		closedWithoutConfirmation?: boolean;
	} ) => {
		const userHasClearedCart = options?.userHasClearedCart ?? false;
		if ( ! options?.closedWithoutConfirmation ) {
			recordTracksEvent( 'calypso_masterbar_checkout_close_modal_submitted', {
				user_has_cleared_cart: userHasClearedCart,
			} );
		}
		recordTracksEvent( 'calypso_masterbar_close_clicked' );
		onLeave( {
			step: stepRef.current,
			hasClearedCart: userHasClearedCart,
		} );
	};

	const confirmOrLeave = ( stepToLeaveTo?: CheckoutLeaveRequest[ 'step' ] ) => {
		// A plain close must not go to a step left over from an earlier
		// `clickStepBack` whose modal was dismissed.
		stepRef.current = stepToLeaveTo;
		if ( shouldClearCartWhenLeaving && ! isSiteMove && responseCart.products.length > 0 ) {
			recordTracksEvent( 'calypso_masterbar_checkout_close_modal_displayed' );
			setIsModalVisible( true );
			return;
		}
		closeAndLeave( { closedWithoutConfirmation: true } );
	};

	const clickClose = () => {
		confirmOrLeave();
	};

	const clickStepBack = ( stepToLeaveTo: 'domains' | 'plans' ) => {
		confirmOrLeave( stepToLeaveTo );
	};

	const clearCartAndLeave = async () => {
		// `replaceProductsInCart` debounces the POST via setTimeout and resolves
		// only after the server confirms. The host's `onLeave` may do a hard
		// navigation (Calypso sets `window.location.href`) which cancels any
		// in-flight or queued requests, so we have to await every cart-clear before
		// leaving — otherwise the items stay on the server and reappear when
		// the user lands back on the signup step.
		const clearPromises: Promise< unknown >[] = [ replaceProductsInCart( [] ) ];
		if ( cartKey !== 'no-site' ) {
			clearPromises.push(
				cartManagerClient.forCartKey( 'no-site' ).actions.replaceProductsInCart( [] )
			);
		}
		if ( cartKey !== 'no-user' ) {
			clearPromises.push(
				cartManagerClient.forCartKey( 'no-user' ).actions.replaceProductsInCart( [] )
			);
		}
		try {
			await Promise.all( clearPromises );
		} catch ( err ) {
			// Leave checkout even if a cart-clear fails so the user is never
			// trapped on the modal, but record the failure so it isn't silent.
			recordTracksEvent( 'calypso_masterbar_checkout_close_modal_clear_failed', {
				error: err instanceof Error ? err.message : String( err ),
			} );
		}
		closeAndLeave( { userHasClearedCart: true } );
	};

	return {
		isModalVisible,
		setIsModalVisible,
		// "Back" asks the cart two questions, and waits on each only until that
		// answer is trustworthy.
		//
		// "Does it hold anything?" decides whether to offer to save the cart. An
		// empty cart is ambiguous mid-update, because the products a checkout URL
		// asks for arrive after the initial fetch, in a second round-trip. A cart
		// that already holds products answers regardless, so later updates — a
		// coupon, a tax recalculation — leave the control alone.
		//
		// "Where does a gift go?" is answered by `gift_details`, which the host
		// reads to send the buyer back to the gifted site, so gift checkouts
		// wait on that datum rather than on the cart settling: a 'no-user' cart
		// never fetches and settles locally empty while the gifted plan is still
		// in flight, and a 'no-site' cart may settle holding a leftover item from
		// an earlier signup. Both look answerable before they are.
		//
		// A failed cart answers neither, but waiting on it would trap the user, so
		// let them leave — without `gift_details`, the host has to go elsewhere.
		// The escape is not permanent: a later reload clears the error.
		isLeaveDisabled:
			! hasCartFailed &&
			( isAwaitingGiftDetails || ( isCartPendingUpdate && responseCart.products.length === 0 ) ),
		clickClose,
		clickStepBack,
		closeAndLeave,
		clearCartAndLeave,
	};
};

export const LeaveCheckoutModal = ( {
	isModalVisible,
	setIsModalVisible,
	closeAndLeave,
	clearCartAndLeave,
}: ReturnType< typeof useCheckoutLeaveModal > ) => {
	const translate = useTranslate();

	const modalTitleText = translate( 'Save your cart for later?' );
	/* translators: The label to a button that will exit checkout without removing items from the shopping cart. */
	const modalPrimaryText = translate( 'Save cart' );
	/* translators: The label to a button that will remove all items from the shopping cart. */
	const modalSecondaryText = translate( 'Empty cart' );

	if ( ! isModalVisible ) {
		return null;
	}

	return (
		<Modal
			title={ modalTitleText }
			onRequestClose={ () => setIsModalVisible( false ) }
			size="small"
		>
			<HStack justify="flex-end" spacing={ 2 }>
				<Button __next40pxDefaultSize variant="tertiary" onClick={ () => clearCartAndLeave() }>
					{ modalSecondaryText }
				</Button>
				<Button __next40pxDefaultSize variant="primary" onClick={ () => closeAndLeave() }>
					{ modalPrimaryText }
				</Button>
			</HStack>
		</Modal>
	);
};
