/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockSite,
	mockSiteSettings,
	mockTeams,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '..';
import '../../../layout';
import '../..';

describe( '/sites/$siteSlug/settings/apm', () => {
	beforeEach( () => {
		config.enable( 'performance/apm' );
		mockSite();
		mockSiteSettings();
	} );

	afterEach( () => {
		config.disable( 'performance/apm' );
	} );

	test( 'renders', async () => {
		mockTeams( [ { slug: 'a8c' } ] );

		renderRoute( `/sites/${ testSite.slug }/settings/apm` );

		expect(
			await screen.findByRole( 'heading', {
				name: 'Application Performance Monitoring (unreleased, not enabled in production)',
			} )
		).toBeVisible();
	} );

	test( 'redirects to /settings when the user isn’t an Automattician', async () => {
		mockTeams();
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
