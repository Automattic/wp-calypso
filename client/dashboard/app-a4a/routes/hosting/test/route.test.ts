/**
 * @vitest-environment jsdom
 */

import { disable, enable } from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockAgencyProducts,
	mockAnnouncements,
	mockLicenses,
	mockReferrals,
	renderRoute,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';
import type { AgencyProductFamily } from '@automattic/api-core';

function mockHostingRequests( products: AgencyProductFamily[] = [] ) {
	mockAgencyProducts( products );
	mockLicenses();
	mockReferrals();
	mockAnnouncements();
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/wpcom/v2/jetpack-licensing/dev-licenses' )
		.query( true )
		.reply( 200, {} );
}

const wpcomPlans = {
	slug: 'wpcom-hosting',
	products: [ 'personal', 'premium', 'business' ].map( ( plan, index ) => ( {
		name: `WordPress.com ${ plan[ 0 ].toUpperCase() }${ plan.slice( 1 ) }`,
		slug: `wpcom-hosting-${ plan }`,
		product_id: 3350 + index,
		currency: 'USD',
		monthly_price: 10,
		yearly_price: 100,
	} ) ),
} as AgencyProductFamily;

describe( '/hosting', () => {
	test( 'renders', async () => {
		mockAgencyProducts();
		mockLicenses();
		mockReferrals();
		mockAnnouncements();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/jetpack-licensing/dev-licenses' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/hosting', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Hosting' } ) ).toBeVisible();
	} );

	describe( 'WordPress.com plan choice', () => {
		afterEach( () => {
			disable( 'a4a/wpcom-plan-choice' );
		} );

		test( 'sells Business only while the flag is off', async () => {
			disable( 'a4a/wpcom-plan-choice' );
			mockHostingRequests( [ wpcomPlans ] );

			renderRoute( '/hosting/wpcom', { app: 'a4a' } );

			expect( await screen.findByText( 'How many sites do you need?' ) ).toBeVisible();
			expect( screen.queryByRole( 'radiogroup', { name: 'Plan' } ) ).not.toBeInTheDocument();
		} );

		test( 'offers every plan with the flag on', async () => {
			enable( 'a4a/wpcom-plan-choice' );
			mockHostingRequests( [ wpcomPlans ] );

			renderRoute( '/hosting/wpcom', { app: 'a4a' } );

			expect( await screen.findByRole( 'radiogroup', { name: 'Plan' } ) ).toBeVisible();
			expect(
				screen.getAllByRole( 'radio', { name: /^(Personal|Premium|Business)/ } )
			).toHaveLength( 3 );
		} );
	} );
} );
