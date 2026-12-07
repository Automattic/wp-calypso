/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockUserSettings, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../me/security-ssh-key';

describe( '/me/security/ssh-key', () => {
	beforeEach( () => {
		mockUserSettings();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/ssh-keys' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/me/security/ssh-key' );

		expect( await screen.findByRole( 'heading', { name: 'SSH keys' } ) ).toBeVisible();
	} );
} );
