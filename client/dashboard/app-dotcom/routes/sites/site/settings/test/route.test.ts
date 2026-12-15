/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockSite,
	mockSiteSettings,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/sites/$siteSlug/settings', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/blog/${ testSite.ID }` )
			.query( true )
			.reply( 404, { code: 'not_found', message: 'The site has no agency.' } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/wp-version` )
			.query( true )
			.reply( 200, '"latest"' );
	} );

	test( 'renders', async () => {
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings` );

		expect( await screen.findByRole( 'heading', { name: 'Settings' } ) ).toBeVisible();
	} );
} );
