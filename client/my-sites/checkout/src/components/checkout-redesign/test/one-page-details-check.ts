/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import {
	checkOnePageDetails,
	onePageDetailsStore,
	useOnePageDetailsCheck,
} from '../one-page-details-check';
import type { CheckoutStepGroupStore } from '@automattic/composite-checkout';

function makeStore( isContactStepComplete: boolean ) {
	const completeContactStep = vi.fn();
	const store = {
		state: { stepCompleteStatus: { 1: isContactStepComplete } },
		actions: {
			getStepNumberFromId: ( id: string ) => ( id === 'contact-form' ? 1 : 0 ),
			getStepCompleteCallback: () => completeContactStep,
		},
	} as unknown as CheckoutStepGroupStore;
	return { store, completeContactStep };
}

describe( 'checkOnePageDetails', () => {
	afterEach( () => onePageDetailsStore.reset() );

	it( 'checks the details when the card stops Pay on one page', () => {
		const { store, completeContactStep } = makeStore( false );
		onePageDetailsStore.set( store );
		checkOnePageDetails();
		expect( completeContactStep ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'leaves details that are already checked alone', () => {
		const { store, completeContactStep } = makeStore( true );
		onePageDetailsStore.set( store );
		checkOnePageDetails();
		expect( completeContactStep ).not.toHaveBeenCalled();
	} );

	it( 'does nothing outside one page', () => {
		expect( () => checkOnePageDetails() ).not.toThrow();
	} );
} );

describe( 'useOnePageDetailsCheck', () => {
	afterEach( () => onePageDetailsStore.reset() );

	it( 'hands over the steps while on one page, and takes them back after', () => {
		const { store } = makeStore( false );
		const { unmount } = renderHook( () => useOnePageDetailsCheck( true, store ) );
		expect( onePageDetailsStore.get() ).toBe( store );
		unmount();
		expect( onePageDetailsStore.get() ).toBeNull();
	} );

	it( 'hands over nothing in any other checkout', () => {
		const { store } = makeStore( false );
		renderHook( () => useOnePageDetailsCheck( false, store ) );
		expect( onePageDetailsStore.get() ).toBeNull();
	} );
} );
