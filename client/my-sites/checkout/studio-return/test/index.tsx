/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import StudioReturn from '../index';

vi.mock( 'calypso/lib/analytics/tracks', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/lib/analytics/tracks' ) >(
		'calypso/lib/analytics/tracks'
	) ),
	recordTracksEvent: vi.fn(),
} ) );

const STUDIO_SITE_ID = 'b419d647-95e0-4b32-95fc-6ee255aa465d';
const EXPECTED_DEEP_LINK = `wp-studio://checkout-return?studioSiteId=${ STUDIO_SITE_ID }&checkoutResult=cancelled`;

describe( 'StudioReturn', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'hands off to Studio on mount without waiting for a click', () => {
		renderWithProvider( <StudioReturn studioSiteId={ STUDIO_SITE_ID } /> );

		expect( browserLocation.assign ).toHaveBeenCalledWith( EXPECTED_DEEP_LINK );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_studio_checkout_return',
			expect.objectContaining( {
				checkout_result: 'cancelled',
				click: false,
				studio_site_id: STUDIO_SITE_ID,
			} )
		);
	} );

	it( 'echoes studioReturnTo when Studio supplied one', () => {
		renderWithProvider(
			<StudioReturn studioSiteId={ STUDIO_SITE_ID } studioReturnTo="publish-site" />
		);

		expect( browserLocation.assign ).toHaveBeenCalledWith(
			expect.stringContaining( 'studioReturnTo=publish-site' )
		);
	} );

	it( 're-fires the handoff from the Open Studio button, recording it as a click', async () => {
		renderWithProvider( <StudioReturn studioSiteId={ STUDIO_SITE_ID } /> );

		// The mount effect already navigated; reset so the click is observable on its own.
		vi.mocked( browserLocation.assign ).mockClear();

		await userEvent.click( screen.getByRole( 'button', { name: /open studio/i } ) );

		expect( browserLocation.assign ).toHaveBeenCalledWith( EXPECTED_DEEP_LINK );
		expect( recordTracksEvent ).toHaveBeenLastCalledWith(
			'calypso_studio_checkout_return',
			expect.objectContaining( { click: true } )
		);
	} );
} );
