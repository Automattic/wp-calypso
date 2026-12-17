/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { CheckoutProvider, useTogglePaymentMethod } from '@automattic/composite-checkout';
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import useRecordApplePayOffered from '../hooks/use-record-apple-pay-offered';
import { getApplePayFlowProps } from '../lib/apple-pay-flow';
import type { PaymentMethod } from '@automattic/composite-checkout';

vi.mock( '@automattic/calypso-config', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	);
	return { ...actual, isEnabled: vi.fn() };
} );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

const method = ( id: string ): PaymentMethod => ( {
	id,
	paymentProcessorId: id,
	label: <span>{ id }</span>,
	submitButton: <button>{ id }</button>,
	inactiveContent: <span>{ id }</span>,
	getAriaLabel: () => id,
	isInitiallyDisabled: id === 'apple-pay',
} );

function withApplePaySession( hasSession: boolean ) {
	if ( hasSession ) {
		Object.assign( window, { ApplePaySession: {} } );
	} else {
		delete ( window as { ApplePaySession?: unknown } ).ApplePaySession;
	}
}

describe( 'Apple Pay flow', () => {
	beforeEach( () => {
		vi.mocked( recordTracksEvent ).mockReset();
		vi.mocked( isEnabled ).mockReturnValue( true );
		withApplePaySession( false );
	} );

	afterAll( () => withApplePaySession( false ) );

	test.each( [
		[ 'Safari', true, true, 'native' ],
		[ 'another browser', false, true, 'qr_code' ],
		[ 'another browser with the flag off', false, false, 'native' ],
	] )( 'is %s', ( _, hasSession, isFlagOn, flow ) => {
		withApplePaySession( hasSession );
		vi.mocked( isEnabled ).mockReturnValue( isFlagOn );
		expect( getApplePayFlowProps( 'apple-pay' ) ).toEqual( { apple_pay_flow: flow } );
	} );

	test( 'is only added to events about Apple Pay', () => {
		expect( getApplePayFlowProps( 'card' ) ).toEqual( {} );
	} );

	test( 'is recorded once when Apple Pay is offered', () => {
		let toggle: ReturnType< typeof useTogglePaymentMethod > = () => {};
		function Recorder() {
			useRecordApplePayOffered();
			toggle = useTogglePaymentMethod();
			return null;
		}
		render(
			<CheckoutProvider
				paymentMethods={ [ method( 'card' ), method( 'apple-pay' ) ] }
				paymentProcessors={ {} }
			>
				<Recorder />
			</CheckoutProvider>
		);
		expect( recordTracksEvent ).not.toHaveBeenCalled();

		act( () => toggle( 'apple-pay', true ) );
		act( () => toggle( 'apple-pay', false ) );
		act( () => toggle( 'apple-pay', true ) );
		expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_checkout_apple_pay_offered', {
			apple_pay_flow: 'qr_code',
		} );
	} );
} );
