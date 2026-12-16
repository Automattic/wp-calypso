/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencyProducts,
	mockAnnouncements,
	mockLicenses,
	mockReferrals,
	renderRoute,
} from '../../../../../test-utils/render-route';
import '../../../../../agency/marketplace/hosting';
import '../../../../../agency/layout';

describe( '/hosting/vip', () => {
	test( 'renders', async () => {
		mockAgencyProducts();
		mockLicenses();
		mockReferrals();
		mockAnnouncements();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/jetpack-licensing/dev-licenses' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/hosting/vip', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'WordPress VIP' } ) ).toBeVisible();
	} );
} );
