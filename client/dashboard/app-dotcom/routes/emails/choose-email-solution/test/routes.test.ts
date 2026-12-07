/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../test-utils/render-route';
import '../../../../../emails/choose-email-plan';

describe( '/emails/choose-email-solution', () => {
	beforeEach( () => {
		config.enable( 'emails/titan-tiers' );
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );
	} );

	afterEach( () => {
		config.disable( 'emails/titan-tiers' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/emails/choose-email-solution' );

		expect( await screen.findByRole( 'heading', { name: 'Email plans' } ) ).toBeVisible();
	} );
} );
