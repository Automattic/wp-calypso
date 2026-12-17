/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	renderRoute,
	testDomain,
} from '../../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/forwarding/edit/$forwardingId', () => {
	beforeEach( () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/all/domain/${ testDomain.domain }/redirects` )
			.query( true )
			.reply( 200, [
				{
					domain_redirect_id: 1,
					domain: testDomain.domain,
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
		renderRoute( `/domains/${ testDomain.domain }/forwarding/edit/1` );

		expect(
			await screen.findByRole( 'heading', { name: 'Edit domain forwarding' } )
		).toBeVisible();
	} );
} );
