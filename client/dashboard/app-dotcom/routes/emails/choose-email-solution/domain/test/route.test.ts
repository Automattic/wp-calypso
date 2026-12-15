/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockSite,
	renderRoute,
	testDomain,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';

describe( '/emails/choose-email-solution/$domain', () => {
	beforeEach( () => {
		mockDomain();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );
	} );

	test( 'renders', async () => {
		renderRoute( `/emails/choose-email-solution/${ testDomain.domain }` );

		expect(
			await screen.findByRole( 'heading', { name: 'Choose an email solution' } )
		).toBeVisible();
	} );
} );
