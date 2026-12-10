/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockPurchase,
	mockSite,
	mockUserSettings,
	renderRoute,
	testPurchase,
	testSite,
} from '../../../../../../../../test-utils/render-route';
import '..';

describe( '/me/billing/purchases/$purchaseId/cancel', () => {
	beforeEach( () => {
		mockUserSettings();
		mockPurchase();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/products/' )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.5/plans' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wpcom/v2/upgrades/${ testPurchase.ID }/cancel-features` )
			.query( true )
			.reply( 200, [] );
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ testSite.ID }/domains` )
			.query( true )
			.reply( 200, { domains: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/cancellation-offers' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/rewind/policies` )
			.query( true )
			.reply( 200, { policies: null } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/rewind/size` )
			.query( true )
			.reply( 200, { ok: true, error: '', size: 0, days_of_backups_saved: 0 } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/upgrades/123/has-extended' )
			.query( true )
			.reply( 200, { has_extended: false } );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/features` )
			.query( true )
			.reply( 200, { active: [], available: {} } );
	} );

	test( 'renders', async () => {
		renderRoute( '/me/billing/purchases/123/cancel' );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscription' } ) ).toBeVisible();
	} );
} );
