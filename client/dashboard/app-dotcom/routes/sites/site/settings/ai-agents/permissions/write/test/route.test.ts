/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSite,
	mockSiteSettings,
	mockTeams,
	mockUserSettings,
	renderRoute,
	testSite,
} from '../../../../../../../../../test-utils/render-route';
import '..';
import '../../../../../layout';

describe( '/sites/$siteSlug/settings/ai-agents/permissions/write', () => {
	beforeEach( () => {
		config.enable( 'wordpress-ai-tools' );
		mockSite();
		mockUserSettings();
		mockSiteSettings();
		mockTeams();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} );
	} );

	afterEach( () => {
		config.disable( 'wordpress-ai-tools' );
	} );

	test( 'renders', async () => {
		mockSite();

		renderRoute( `/sites/${ testSite.slug }/settings/ai-agents/permissions/write` );

		expect( await screen.findByRole( 'heading', { name: 'Write' } ) ).toBeVisible();
	} );
} );
