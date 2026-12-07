/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, renderRoute, testSite } from '../../../../test-utils/render-route';
import '../../../../../../emails/choose-email-solution';

describe( '/emails/choose-email-solution/$domain', () => {
	beforeEach( () => {
		mockPreferences();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/domain-details/example.com/' )
			.query( true )
			.reply( 200, { domain: 'example.com', blog_id: testSite.ID } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }` )
			.query( true )
			.reply( 200, testSite );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		await renderRoute( '/emails/choose-email-solution/example.com' );

		expect(
			await screen.findByRole( 'heading', { name: 'Choose an email solution' } )
		).toBeVisible();
	} );
} );
