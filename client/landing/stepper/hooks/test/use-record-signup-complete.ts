/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { vi } from 'vitest';
import { ONBOARD_STORE } from 'calypso/landing/stepper/stores';
import { recordSignupComplete } from 'calypso/lib/analytics/signup';
import { useRecordSignupComplete } from '../use-record-signup-complete';
import type { OnboardActions } from '@automattic/data-stores';

vi.mock( 'calypso/lib/analytics/signup', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'calypso/lib/analytics/signup' ) >() ),
	recordSignupComplete: vi.fn(),
} ) );

vi.mock( 'calypso/signup/storageUtils', () => ( {
	getSignupIsNewUserAndClear: vi.fn( () => true ),
} ) );

vi.mock( '../use-site', () => ( {
	useSite: () => ( { ID: 123, options: { theme_slug: 'pub/cards' } } ),
} ) );

const onboardActions = dispatch( ONBOARD_STORE ) as OnboardActions;

const recordFor = ( search: string ) => {
	window.history.pushState( {}, '', `/setup/onboarding/processing${ search }` );
	const { result } = renderHook( () => useRecordSignupComplete( 'onboarding' ) );
	result.current( {} );
	return vi.mocked( recordSignupComplete ).mock.calls[ 0 ][ 0 ] as Record< string, unknown >;
};

describe( 'useRecordSignupComplete', () => {
	beforeEach( () => {
		vi.mocked( recordSignupComplete ).mockClear();
		onboardActions.setBlueprint( null );
	} );

	it( 'records the blueprint and the booking link from the URL when the store is empty', () => {
		const props = recordFor(
			'?blueprint=zoom&build_dest=simple&zoom_booking_url=https%3A%2F%2Fscheduler.zoom.us%2Fjane'
		);

		expect( props ).toMatchObject( { blueprint: 'zoom', hasZoomBookingUrl: true } );
	} );

	it( 'records a blueprint run without a booking link as such', () => {
		expect( recordFor( '?blueprint=zoom&build_dest=simple' ) ).toMatchObject( {
			blueprint: 'zoom',
			hasZoomBookingUrl: false,
		} );
	} );

	it( 'prefers the blueprint the store holds', () => {
		onboardActions.setBlueprint( 'zoom' );

		expect( recordFor( '?blueprint=other' ) ).toMatchObject( { blueprint: 'zoom' } );
	} );

	it( 'leaves both out of a run that is not a blueprint run', () => {
		const props = recordFor( '?zoom_booking_url=https%3A%2F%2Fscheduler.zoom.us%2Fjane' );

		expect( props.blueprint ).toBeUndefined();
		expect( props.hasZoomBookingUrl ).toBeUndefined();
	} );
} );
