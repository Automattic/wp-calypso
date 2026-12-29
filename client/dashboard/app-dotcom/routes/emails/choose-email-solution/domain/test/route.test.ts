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
import '../../..';

describe( '/emails/choose-email-solution/$domain', () => {
	test( 'renders', async () => {
		mockDomain();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/products` )
			.query( true )
			.reply( 200, {} );

		renderRoute( `/emails/choose-email-solution/${ testDomain.domain }` );

		expect(
			await screen.findByRole( 'heading', { name: 'Choose an email solution' } )
		).toBeVisible();
	} );

	test.each( [
		{ id: 'site_redirect', label: 'Site Redirect' },
		{ id: 'default_address', label: 'Default Address' },
	] as const )( 'redirects to the Emails page for a domain of type $id', async ( subtype ) => {
		mockDomain( {
			...testDomain,
			subtype,
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/me/mailboxes' )
			.query( true )
			.reply( 200, [] );

		const { router } = renderRoute( `/emails/choose-email-solution/${ testDomain.domain }` );

		expect( await screen.findByRole( 'heading', { name: 'Emails' } ) ).toBeVisible();
		expect( router.state.location.href ).toBe( '/emails' );
	} );
} );
