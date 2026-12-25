/**
 * @vitest-environment jsdom
 */

import { DomainSubtype, EmailProvider } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute } from '../../../../../test-utils/render-route';
import '..';

describe( '/emails/add-forwarder', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/me/mailboxes' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		renderRoute( '/emails/add-forwarder' );

		expect( await screen.findByRole( 'heading', { name: 'Add email forwarder' } ) ).toBeVisible();
	} );

	test( 'preselects the domain named in the URL', async () => {
		const domain = 'example.com';
		nock.cleanAll();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1/me/mailboxes' )
			.query( true )
			.reply( 200, [
				{ account_type: EmailProvider.Forwarding, domains: [ { domain } ], emails: [] },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ domain }/email` )
			.query( true )
			.reply( 200, { forwards: [], max_forwards: 100 } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/domain-details/${ domain }/` )
			.reply( 200, {
				domain,
				has_wpcom_nameservers: true,
				subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ domain }/dns` )
			.reply( 200, { records: [] } );

		renderRoute( `/emails/add-forwarder?domainName=${ domain }` );

		expect( await screen.findByRole( 'combobox', { name: 'Domain' } ) ).toHaveValue( domain );
	} );
} );
