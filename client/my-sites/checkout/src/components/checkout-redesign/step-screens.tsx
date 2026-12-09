import {
	isDomainProduct,
	isGoogleWorkspace,
	isTitanMail,
	isWpComPlan,
} from '@automattic/calypso-products';
import {
	Button,
	FormStatus,
	PAYMENT_METHOD_STEP_ID,
	useFormStatus,
} from '@automattic/composite-checkout';
import { useShoppingCart } from '@automattic/shopping-cart';
import { isWpComProductRenewal } from '@automattic/wpcom-checkout';
import { Icon, check } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';
import type { ResponseCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

/** Variant 2's first step: the cart's cards, before the contact details. */
export const ORDER_STEP_ID = 'review-order-step';
export const CONTACT_STEP_ID = 'contact-form';

/**
 * Whether the order step has something to decide: a new plan's
 * term, a domain, or email. A renewal, an upgrade or an add-on on its own
 * has nothing to pick there.
 */
export function hasOrderChoices( products: ResponseCartProduct[] ) {
	return products.some(
		( product ) =>
			( isWpComPlan( product.product_slug ) && ! isWpComProductRenewal( product ) ) ||
			isDomainProduct( product ) ||
			isTitanMail( product ) ||
			isGoogleWorkspace( product )
	);
}

/**
 * The step Variant 2 opens on: the order when there's something to choose in
 * it, else the details still to fill in, else payment.
 */
export function getStartStepId( {
	opensOnOrder,
	hasContactStep,
	isContactDone,
}: {
	opensOnOrder: boolean;
	hasContactStep: boolean;
	isContactDone: boolean;
} ) {
	if ( opensOnOrder ) {
		return ORDER_STEP_ID;
	}
	return hasContactStep && ! isContactDone ? CONTACT_STEP_ID : PAYMENT_METHOD_STEP_ID;
}

/**
 * A new screen takes keyboard focus at its heading (or the step itself where
 * the heading is hidden, as on the order), so nobody is left at the top of the
 * page; the button that moved them has gone with the old screen.
 */
function focusActiveStep() {
	const step = document.querySelector< HTMLElement >(
		'.checkout-wrapper.checkout-redesign .checkout-step.is-active'
	);
	const header = step?.querySelector< HTMLElement >( '.checkout-step__header' );
	const target = header && header.offsetParent ? header : step;
	if ( ! target ) {
		return;
	}
	// Focusable just for this, and back as it was once focus moves on.
	if ( ! target.hasAttribute( 'tabindex' ) ) {
		target.setAttribute( 'tabindex', '-1' );
		target.addEventListener( 'blur', () => target.removeAttribute( 'tabindex' ), { once: true } );
	}
	target.focus( { preventScroll: true } );
}

/**
 * The step group's state as a string, so React re-renders when a step opens
 * or completes (the store changes its state in place).
 */
function useStepGroupSnapshot( store: CheckoutStepGroupStore, isEnabled: boolean ) {
	// Only an arm with step screens listens; elsewhere this adds no re-renders.
	const subscribe = useCallback(
		( onChange: () => void ) =>
			isEnabled ? store.subscription.subscribe( onChange ) : () => undefined,
		[ store, isEnabled ]
	);
	const getSnapshot = () =>
		isEnabled
			? `${ store.state.activeStepNumber }|${ JSON.stringify( store.state.stepCompleteStatus ) }`
			: '';
	useSyncExternalStore( subscribe, getSnapshot );
	return store.state;
}

/**
 * Variant 2 moves through its steps one screen at a time:
 *
 * - It opens on the order when there's something to choose in it, even when
 *   checkout completes the steps after it for someone whose details are on
 *   file (they stay complete, so Continue goes straight to payment). With
 *   nothing to choose, it opens on the details, or on payment when those
 *   are on file: no step that's only there to be clicked through. Which it
 *   is comes from the cart checkout opened with, so removing an item
 *   doesn't skip past the order.
 * - Each new step starts at the top of the page.
 *
 * `userMoved` is set by the tracker and the summary's button, so only a move
 * someone made sticks.
 */
export function useStepScreens( store: CheckoutStepGroupStore, isEnabled: boolean ) {
	const state = useStepGroupSnapshot( store, isEnabled );
	const userMoved = useRef( false );
	const [ hasMoved, setHasMoved ] = useState( false );
	const { responseCart, isLoading } = useShoppingCart( useCheckoutCartKey() );
	// Settled once the cart has loaded, and kept.
	const [ opensOnOrder, setOpensOnOrder ] = useState< boolean | null >( null );
	if ( opensOnOrder === null && ! isLoading && responseCart.products.length > 0 ) {
		setOpensOnOrder( hasOrderChoices( responseCart.products ) );
	}
	const { activeStepNumber, stepCompleteStatus } = state;
	const numberOf = ( stepId: string ) => store.actions.getStepNumberFromId( stepId );
	const isDone = ( stepId: string ) => !! stepCompleteStatus[ numberOf( stepId ) ?? 0 ];
	const startStepId =
		opensOnOrder === null
			? undefined
			: getStartStepId( {
					opensOnOrder,
					hasContactStep: !! numberOf( CONTACT_STEP_ID ),
					isContactDone: isDone( CONTACT_STEP_ID ),
				} );
	const startStep = startStepId ? numberOf( startStepId ) : undefined;

	useEffect( () => {
		if ( ! isEnabled || ! startStep || userMoved.current ) {
			return;
		}
		// Completing every step leaves none open (0); either way, back to the start.
		if ( activeStepNumber !== startStep ) {
			store.actions.setActiveStepNumber( startStep );
		}
	}, [ isEnabled, startStep, activeStepNumber, store ] );

	const previousStep = useRef( activeStepNumber );
	useEffect( () => {
		if ( ! isEnabled || previousStep.current === activeStepNumber ) {
			return;
		}
		previousStep.current = activeStepNumber;
		if ( userMoved.current ) {
			window.scrollTo( { top: 0 } );
			focusActiveStep();
		}
	}, [ isEnabled, activeStepNumber ] );

	const stepIdOf = ( stepNumber: number ) =>
		Object.entries( state.stepIdMap ).find( ( [ , num ] ) => num === stepNumber )?.[ 0 ];
	const isComplete = ( stepId: string ) => !! numberOf( stepId ) && isDone( stepId );

	const goTo = async ( stepId: string ) => {
		userMoved.current = true;
		setHasMoved( true );
		await store.actions.makeStepActive( stepId );
	};

	return {
		/** Someone has moved between steps: from then on, a new step eases in. */
		hasMoved,
		activeStepId: stepIdOf( activeStepNumber ),
		hasStep: ( stepId: string ) => !! store.actions.getStepNumberFromId( stepId ),
		isComplete,
		goTo,
	};
}

export type StepScreens = ReturnType< typeof useStepScreens >;

/**
 * The three steps across the top: Your order, Contact information (or Billing
 * information), Payment. A done step has a green tick and goes back to it; the
 * current one is blue; the ones to come are outlined.
 */
export function StepTracker( {
	steps,
	contactLabel,
	isCompact = false,
}: {
	steps: StepScreens;
	contactLabel: string;
	/** Phones: "Step 1 of 3" and the step's name, in place of the three steps. */
	isCompact?: boolean;
} ) {
	const translate = useTranslate();
	const items = [
		{ id: ORDER_STEP_ID, label: translate( 'Your order' ) },
		{ id: CONTACT_STEP_ID, label: contactLabel },
		{ id: PAYMENT_METHOD_STEP_ID, label: translate( 'Payment' ) },
	].filter( ( item ) => steps.hasStep( item.id ) );
	const activeIndex = items.findIndex( ( item ) => item.id === steps.activeStepId );

	if ( isCompact ) {
		return (
			<p className="checkout-redesign-tracker is-compact" aria-live="polite">
				<span>
					{ translate( 'Step %(step)d of %(total)d', {
						args: { step: activeIndex + 1, total: items.length },
					} ) }
				</span>
				<span className="checkout-redesign-tracker__current">{ items[ activeIndex ]?.label }</span>
			</p>
		);
	}

	return (
		<nav
			className="checkout-redesign-tracker"
			aria-label={ String( translate( 'Checkout steps' ) ) }
		>
			<ol>
				{ items.map( ( item, index ) => {
					let state = 'is-next';
					if ( index < activeIndex ) {
						state = 'is-done';
					} else if ( index === activeIndex ) {
						state = 'is-current';
					}
					const body = (
						<>
							<span className="checkout-redesign-tracker__dot" aria-hidden>
								{ state === 'is-done' ? <Icon icon={ check } size={ 16 } /> : index + 1 }
							</span>
							<span className="checkout-redesign-tracker__label">
								{ item.label }
								{ state === 'is-done' && (
									<span className="screen-reader-text">{ translate( ', done' ) }</span>
								) }
							</span>
						</>
					);
					return (
						<Fragment key={ item.id }>
							{ index > 0 && <li className="checkout-redesign-tracker__line" aria-hidden /> }
							<li
								className={ clsx( 'checkout-redesign-tracker__step', state ) }
								aria-current={ state === 'is-current' ? 'step' : undefined }
							>
								{ state === 'is-done' ? (
									<button type="button" onClick={ () => steps.goTo( item.id ) }>
										{ body }
									</button>
								) : (
									<span>{ body }</span>
								) }
							</li>
						</Fragment>
					);
				} ) }
			</ol>
		</nav>
	);
}

/**
 * The summary's button for the step on screen: "Continue to contact
 * information" on the order, "Continue to payment" on the contact details,
 * then checkout's own Pay button (`submit`) with what goes under it.
 */
export function StepScreenAction( {
	steps,
	contactLabel,
	submit,
}: {
	steps: StepScreens;
	contactLabel: string;
	submit: ReactNode;
} ) {
	const translate = useTranslate();
	const { formStatus } = useFormStatus();
	const { activeStepId } = steps;

	if ( ! activeStepId || activeStepId === PAYMENT_METHOD_STEP_ID ) {
		return <>{ submit }</>;
	}

	const isContactNext =
		activeStepId === ORDER_STEP_ID &&
		steps.hasStep( CONTACT_STEP_ID ) &&
		! steps.isComplete( CONTACT_STEP_ID );
	const label = isContactNext
		? translate( 'Continue to %(step)s', {
				args: { step: contactLabel.toLowerCase() },
				comment: 'The next checkout step, e.g. "Continue to contact information"',
			} )
		: translate( 'Continue to payment' );
	const isValidating = formStatus === FormStatus.VALIDATING;

	return (
		<div className="checkout-steps__submit-button-wrapper checkout-redesign-step-action">
			<Button
				type="button"
				buttonType="primary"
				fullWidth
				disabled={ formStatus !== FormStatus.READY }
				isBusy={ isValidating }
				onClick={ () => steps.goTo( isContactNext ? CONTACT_STEP_ID : PAYMENT_METHOD_STEP_ID ) }
			>
				{ isValidating ? translate( 'Please wait…' ) : label }
			</Button>
		</div>
	);
}
