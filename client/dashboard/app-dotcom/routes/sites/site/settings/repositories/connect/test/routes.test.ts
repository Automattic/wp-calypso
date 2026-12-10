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
} from '../../../../../../../../test-utils/render-route';
import '..';
import '../../../../layout';

describe( '/sites/$siteSlug/settings/repositories/connect', () => {
	beforeEach( () => {
		mockPreferences();
		mockSiteSettings();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/wpcom/v2/hosting/github/installations' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/sites/${ testSite.ID }/hosting/code-deployments` )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings/repositories/connect` );

		expect( await screen.findByRole( 'heading', { name: 'Connect Repository' } ) ).toBeVisible();
	} );
} );
