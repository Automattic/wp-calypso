import { useEffect } from 'react';
import { createValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';

const CONTACT_STEP_ID = 'contact-form';

/**
 * On one page, the details checked by Pay. Set by checkout while the details
 * and payment are open together; empty otherwise.
 */
export const onePageDetailsStore = createValueStore< CheckoutStepGroupStore | null >( null );

/**
 * Hands checkout's steps to `checkOnePageDetails` while the details and
 * payment are open together. Elsewhere it does nothing.
 */
export function useOnePageDetailsCheck( isOnePage: boolean, store: CheckoutStepGroupStore ) {
	useEffect( () => {
		if ( ! isOnePage ) {
			return;
		}
		onePageDetailsStore.set( store );
		return () => {
			if ( onePageDetailsStore.get() === store ) {
				onePageDetailsStore.set( null );
			}
		};
	}, [ isOnePage, store ] );
}

/**
 * A payment method's own fields stopped Pay before it could check the details
 * above them. On one page, check those too, so every missing field says so at
 * once rather than only the card's. Elsewhere the details were checked before
 * payment, so this does nothing.
 */
export function checkOnePageDetails(): void {
	const store = onePageDetailsStore.get();
	if ( ! store ) {
		return;
	}
	const contactStepNumber = store.actions.getStepNumberFromId( CONTACT_STEP_ID );
	if ( ! contactStepNumber || store.state.stepCompleteStatus[ contactStepNumber ] ) {
		return;
	}
	store.actions.getStepCompleteCallback( contactStepNumber )();
}
