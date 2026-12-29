/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { isSupportSession } from '@automattic/calypso-support-session';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import {
	mockTeams,
	mockUserSettings,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '..';
import '../..';

vi.mock( '@automattic/calypso-support-session', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-support-session' ) >() ),
	isSupportSession: vi.fn( () => false ),
} ) );

describe( '/me/security/sessions', () => {
	afterEach( () => {
		config.disable( 'me/sessions' );
		vi.mocked( isSupportSession ).mockReset();
	} );

	test( 'renders for staff with two-step authentication', async () => {
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [] );

		renderRoute( '/me/security/sessions' );

		expect( await screen.findByRole( 'heading', { name: 'Active sessions' } ) ).toBeVisible();
	} );

	test( 'redirects an out-of-range page to the last page', async () => {
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: true } );
		mockTeams( [ { slug: 'a8c' } ] );
		for ( const page of [ 9, 2 ] ) {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/me/sessions' )
				.query( ( query ) => query.page === String( page ) && query.per_page === '20' )
				.reply( 200, [], { 'X-WP-Total': '21', 'X-WP-TotalPages': '2' } );
		}
		const { router } = renderRoute( '/me/security/sessions?page=9' );
		expect( await screen.findByRole( 'heading', { name: 'Active sessions' } ) ).toBeVisible();
		expect( router.history.location.search ).toBe( '?page=2' );
	} );

	test( 'offers two-step setup without requesting sessions when two-step is off', async () => {
		config.enable( 'me/sessions' );
		mockUserSettings( { two_step_enabled: false } );
		mockTeams( [ { slug: 'a8c' } ] );
		const sessions = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/sessions' )
			.query( true )
			.reply( 200, [] );
		renderRoute( '/me/security/sessions' );
		expect(
			await screen.findByRole( 'link', { name: 'Set up two-step authentication' } )
		).toHaveAttribute( 'href', '/me/security/two-step-auth' );
		expect( sessions.isDone() ).toBe( false );
	} );

	test.each( [
		{ reason: 'impersonating a user', enabled: true, teams: [ { slug: 'a8c' } ], support: true },
		{ reason: 'the feature is disabled', enabled: false, teams: [ { slug: 'a8c' } ] },
		{ reason: 'the staff lookup fails', enabled: true, teams: null },
		{ reason: 'the user is not staff', enabled: true, teams: [] },
	] )( 'redirects to Security when $reason', async ( { enabled, teams, support = false } ) => {
		vi.mocked( isSupportSession ).mockReturnValue( support );
		if ( enabled ) {
			config.enable( 'me/sessions' );
		}
		mockUserSettings();
		if ( teams ) {
			mockTeams( teams );
		} else {
			nock( 'https://public-api.wordpress.com' )
				.persist()
				.get( '/rest/v1.2/read/teams' )
				.query( true )
				.reply( 500, {} );
		}
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/account-recovery' )
			.query( true )
			.reply( 200, {} )
			.get( '/rest/v1.1/me/connected-applications' )
			.query( true )
			.reply( 200, { connected_applications: [] } )
			.get( '/wpcom/v2/me/ssh-keys' )
			.query( true )
			.reply( 200, [] )
			.get( '/wpcom/v2/me/legacy-contacts' )
			.query( true )
			.reply( 200, [] );

		renderRoute( '/me/security/sessions' );

		expect( await screen.findByRole( 'heading', { name: 'Security' } ) ).toBeVisible();
	} );
} );
