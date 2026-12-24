/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute, testDomain, testSite } from '../../../../../test-utils/render-route';
import '..';

describe( '/emails/choose-domain', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/all-domains' )
			.query( true )
			.reply( 200, {
				domains: [
					{
						domain: testDomain.domain,
						blog_id: testSite.ID,
						subtype: { id: 'domain_registration', label: 'Domain Registration' },
					},
				],
			} );
	} );

	test( 'renders', async () => {
		renderRoute( '/emails/choose-domain' );

		expect( await screen.findByRole( 'heading', { name: 'Choose a domain' } ) ).toBeVisible();
	} );
} );
