/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/security-two-step-auth-app';

describe( '/me/security/two-step-auth/app', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/meta/sms-country-codes/' )
			.query( true )
			.reply( 200, [
				{ code: 'US', country_name: 'United States', name: 'United States', numeric_code: '+1' },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/two-step/app-auth-setup' )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/two-step-auth/app' );

		expect( await screen.findByRole( 'heading', { name: 'Set up using an app' } ) ).toBeVisible();
	} );
} );
