/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/security-two-step-auth-backup-codes';

describe( '/me/security/two-step-auth/backup-codes', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/meta/sms-country-codes/' )
			.query( true )
			.reply( 200, [
				{ code: 'US', country_name: 'United States', name: 'United States', numeric_code: '+1' },
			] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/two-step-auth/backup-codes' );

		expect( await screen.findByRole( 'heading', { name: 'Backup codes' } ) ).toBeVisible();
	} );
} );
