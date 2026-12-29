/**
 * @vitest-environment jsdom
 */

import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { queryClient, render } from '../../../test-utils';
import GiftPromoBar from '../index';

const PREFERENCE = 'hosting-dashboard-gift-promo-bar-dismissed';
const mockState = vi.hoisted( () => ( { flag: true, isDesktop: false, isBlackFriday: false } ) );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-config' ) >() ),
	isEnabled: () => mockState.flag,
} ) );

vi.mock( '@wordpress/compose', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/compose' ) >() ),
	useViewportMatch: () => mockState.isDesktop,
} ) );

vi.mock( 'calypso/lib/promotions/black-friday-2026', () => ( {
	isBlackFriday2026Active: () => mockState.isBlackFriday,
} ) );

let setVisible: ( isIntersecting: boolean ) => void;

beforeEach( () => {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			constructor( callback: ( entries: { isIntersecting: boolean }[] ) => void ) {
				setVisible = ( isIntersecting ) => callback( [ { isIntersecting } ] );
			}
			observe() {}
			disconnect() {}
		}
	);
} );

afterEach( () => {
	vi.unstubAllGlobals();
} );

function mockPreferences( dismissedAt = '' ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.reply( 200, { calypso_preferences: { [ PREFERENCE ]: dismissedAt } } );
}

function renderBar( state: Partial< typeof mockState > = {} ) {
	Object.assign( mockState, { flag: true, isDesktop: false, isBlackFriday: false }, state );
	return render( <GiftPromoBar />, { queryClient } );
}

describe( '<GiftPromoBar>', () => {
	test( 'links to the gift landing page and saves the dismissal', async () => {
		mockPreferences();
		const save = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences', ( body ) => !! body.calypso_preferences?.[ PREFERENCE ] )
			.reply( 200, { calypso_preferences: { [ PREFERENCE ]: '2026-12-21' } } );
		renderBar();

		expect( await screen.findByRole( 'link', { name: 'Learn more.' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/gift-a-website/'
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Dismiss' } ) );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		await waitFor( () => expect( save.isDone() ).toBe( true ) );
	} );

	test( 'records a view only once the bar is visible', async () => {
		mockPreferences();
		const { recordTracksEvent } = renderBar();
		await screen.findByRole( 'link', { name: 'Learn more.' } );

		act( () => setVisible( false ) );
		expect( recordTracksEvent ).not.toHaveBeenCalled();

		act( () => setVisible( true ) );
		expect( recordTracksEvent ).toHaveBeenCalledExactlyOnceWith(
			'calypso_wpcom_gift_dashboard_promo_bar_view'
		);
	} );

	test( 'renders nothing once dismissed', async () => {
		const load = mockPreferences( '2026-12-21' );
		renderBar();

		await waitFor( () => expect( load.isDone() ).toBe( true ) );
		await waitFor( () => expect( queryClient.isFetching() ).toBe( 0 ) );
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	test.each( [ { flag: false }, { isDesktop: true }, { isBlackFriday: true } ] )(
		'renders nothing without loading preferences with %o',
		( state ) => {
			renderBar( state );

			expect( queryClient.isFetching() ).toBe( 0 );
			expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		}
	);
} );
