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
			.get( `/wpcom/v2/upgrades/${ testPurchase.ID }/has-extended` )
			.query( true )
			.reply( 200, { has_extended: false } );
	} );

	test( 'renders', async () => {
		mockPurchase();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/features` )
			.query( true )
			.reply( 200, { active: [], available: {} } );

		renderRoute( `/me/billing/purchases/${ testPurchase.ID }/cancel` );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscription' } ) ).toBeVisible();
	} );

	// A disconnected Jetpack site, or a deleted one, still has an owner who pays for its purchases.
	test( 'renders when the owner was removed from the site', async () => {
		mockPurchase( {
			...testPurchase,
			product_name: 'Jetpack Scan',
			product_slug: 'jetpack_scan',
			product_type: 'jetpack',
			is_plan: false,
		} );
		const unauthorized = { error: 'unauthorized', message: 'User cannot access this site.' };
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }` )
			.query( true )
			.reply( 403, unauthorized );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/sites/${ testSite.ID }/features` )
			.query( true )
			.reply( 403, unauthorized );
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.2/upgrades' )
			.query( ( query ) => 'site' in query )
			.reply( 403, unauthorized );

		renderRoute( `/me/billing/purchases/${ testPurchase.ID }/cancel` );

		expect( await screen.findByRole( 'heading', { name: 'Cancel subscription' } ) ).toBeVisible();
	} );
} );
