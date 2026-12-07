/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../../../me/security-legacy-contact/print';

describe( '/me/security/legacy-contact/print', () => {
	beforeEach( () => {
		config.enable( 'me/legacy-contact' );
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/legacy-contacts' )
			.query( true )
			.reply( 200, [] );
	} );

	afterEach( () => {
		config.disable( 'me/legacy-contact' );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/legacy-contact/print' );

		expect( await screen.findByRole( 'heading', { name: 'Legacy contact' } ) ).toBeVisible();
	} );
} );
