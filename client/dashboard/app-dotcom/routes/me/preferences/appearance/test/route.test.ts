/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import {
	mockPreferences,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import { isDashboardBackport } from '../../../../../../utils/is-dashboard-backport';
import '..';
import '../..';

vi.mock( '../../../../../../utils/is-dashboard-backport', () => ( {
	isDashboardBackport: vi.fn( () => false ),
} ) );

describe( '/me/preferences/appearance', () => {
	beforeEach( () => {
		config.enable( 'dashboard/dark-mode-rollout' );
		mockPreferences();
		mockUserSettings();
	} );

	afterEach( () => {
		config.disable( 'dashboard/dark-mode-rollout' );
		vi.mocked( isDashboardBackport ).mockReturnValue( false );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/preferences/appearance' );

		expect( await screen.findByRole( 'heading', { name: 'Appearance' } ) ).toBeVisible();
	} );

	test( 'redirects to /me/preferences in the Dashboard backport', async () => {
		vi.mocked( isDashboardBackport ).mockReturnValue( true );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/blocks/sites' )
			.query( true )
			.reply( 200, { sites: [] } );

		const { router } = renderRoute( '/me/preferences/appearance' );

		expect( await screen.findByRole( 'heading', { name: 'Preferences' } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( '/me/preferences' );
	} );

	test.each( [ 'darkMode', 'colorScheme' ] )(
		'shows the not found page when the app doesn’t support %s',
		async ( feature ) => {
			renderRoute( '/me/preferences/appearance', { supports: { [ feature ]: false } } );

			expect( await screen.findByRole( 'heading', { name: '404 Not Found' } ) ).toBeVisible();
		}
	);
} );
