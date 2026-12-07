/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute } from '../../../test-utils/render-route';
import '../../../../../emails/choose-domain';

describe( '/emails/choose-domain', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/all-domains' )
			.query( true )
			.reply( 200, {
				domains: [
					{
						domain: 'example.com',
						blog_id: 1,
						subtype: { id: 'domain_registration', label: 'Domain Registration' },
					},
				],
			} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/emails/choose-domain' );

		expect( await screen.findByRole( 'heading', { name: 'Choose a domain' } ) ).toBeVisible();
	} );
} );
