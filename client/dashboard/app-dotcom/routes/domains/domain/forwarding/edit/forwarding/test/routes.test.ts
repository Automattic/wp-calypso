/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockDomain,
	renderRoute,
} from '../../../../../../test-utils/render-route';
import '../../../../../../../../domains/domain-forwarding/edit';

describe( '/domains/$domainName/forwarding/edit/$forwardingId', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/sites/all/domain/example.com/redirects' )
			.query( true )
			.reply( 200, [
				{
					domain_redirect_id: 1,
					domain: 'example.com',
					subdomain: '',
					target_host: 'example.org',
					target_path: '/',
					forward_paths: false,
					is_secure: true,
					is_permanent: false,
					is_active: true,
				},
			] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/forwarding/edit/1' );

		expect(
			await screen.findByRole( 'heading', { name: 'Edit domain forwarding' } )
		).toBeVisible();
	} );
} );
