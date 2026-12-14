/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../..';
import '../../../layout';

describe( '/sites/$siteSlug/settings/apm', () => {
	beforeEach( () => {
		config.enable( 'performance/apm' );
		mockPreferences();
		mockSiteSettings();
	} );

	afterEach( () => {
		config.disable( 'performance/apm' );
	} );

	function mockTeams( teams: { slug: string }[] ) {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { teams } );
	}

	test( 'renders', async () => {
		mockTeams( [ { slug: 'a8c' } ] );
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings/apm` );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Application Performance Monitoring (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );

	test( 'redirects to /settings when the user isn’t an Automattician', async () => {
		mockTeams( [] );
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/blog/${ testSite.ID }` )
			.query( true )
			.reply( 404, { code: 'not_found', message: 'The site has no agency.' } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/wp-version` )
			.query( true )
			.reply( 200, '"latest"' );

		const { router } = renderRoute( `/sites/${ testSite.slug }/settings/apm` );

		await waitFor( () =>
			expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }/settings` )
		);
		expect(
			await screen.findByRole( 'button', { name: 'Dismiss this notice' } )
		).toHaveTextContent( 'You don’t have permission to view the requested page.' );
	} );
} );
